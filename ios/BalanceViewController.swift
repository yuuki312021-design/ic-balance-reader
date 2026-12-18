import UIKit
import WebKit
import CoreNFC

final class BalanceViewController: UIViewController, WKNavigationDelegate, WKScriptMessageHandler, NFCTagReaderSessionDelegate {
    private var webView: WKWebView!
    private var session: NFCTagReaderSession?
    private var requestID: String?
    private var reading = false
    private var pageURL: URL!

    override func viewDidLoad() {
        super.viewDidLoad()
        guard let page = Bundle.main.url(forResource: "index", withExtension: "html") else { return }
        pageURL = page.standardizedFileURL
        let controller = WKUserContentController()
        controller.add(self, name: "reader")
        let configuration = WKWebViewConfiguration()
        configuration.userContentController = controller
        webView = WKWebView(frame: .zero, configuration: configuration)
        webView.navigationDelegate = self
        view = webView
        webView.loadFileURL(page, allowingReadAccessTo: page)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let allowed = navigationAction.targetFrame?.isMainFrame == true && navigationAction.request.url?.standardizedFileURL == pageURL
        decisionHandler(allowed ? .allow : .cancel)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "reader", message.frameInfo.isMainFrame,
              message.frameInfo.request.url?.standardizedFileURL == pageURL,
              let body = message.body as? [String: String], body.count == 2,
              let action = body["action"], let id = body["requestId"],
              !id.isEmpty, id.count <= 64,
              id.range(of: "^[a-z0-9-]+$", options: .regularExpression) != nil else { return }
        if action == "cancel" {
            guard requestID == id else { return }
            let previous = session
            session = nil
            requestID = nil
            reading = false
            previous?.invalidate()
            return
        }
        guard action == "read" else { return }
        let previous = session
        session = nil
        requestID = nil
        reading = false
        previous?.invalidate()
        guard NFCTagReaderSession.readingAvailable else { deliver(requestID: id, status: "unsupported"); return }
        guard let next = NFCTagReaderSession(pollingOption: .iso18092, delegate: self, queue: .main) else {
            deliver(requestID: id, status: "failure")
            return
        }
        session = next
        requestID = id
        next.alertMessage = "交通系ICカードをiPhoneの上部にかざしてください。"
        next.begin()
    }

    func tagReaderSessionDidBecomeActive(_ session: NFCTagReaderSession) {}

    func tagReaderSession(_ session: NFCTagReaderSession, didInvalidateWithError error: Error) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.session === session, let id = self.requestID else { return }
            self.session = nil
            self.requestID = nil
            self.reading = false
            let code = (error as? NFCReaderError)?.code
            self.deliver(requestID: id, status: code == .readerSessionInvalidationErrorUserCanceled ? "cancelled" : "failure")
        }
    }

    func tagReaderSession(_ session: NFCTagReaderSession, didDetect tags: [NFCTag]) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.session === session, let id = self.requestID, !self.reading else { return }
            self.reading = true
            guard tags.count == 1 else {
                self.finish(session: session, requestID: id, status: "failure", errorMessage: "カードを1枚だけかざしてください。")
                return
            }
            guard case let .feliCa(tag) = tags[0], tag.currentSystemCode == Data([0x00, 0x03]) else {
                self.finish(session: session, requestID: id, status: "unsupported", errorMessage: "対応する交通系ICカードではありません。")
                return
            }
            session.connect(to: tags[0]) { [weak self] error in
                DispatchQueue.main.async { [weak self] in
                    guard let self = self, self.isActive(session: session, requestID: id) else { return }
                    guard error == nil else {
                        self.finish(session: session, requestID: id, status: "failure", errorMessage: "カードに接続できませんでした。")
                        return
                    }
                    guard tag.currentSystemCode == Data([0x00, 0x03]) else {
                        self.finish(session: session, requestID: id, status: "unsupported", errorMessage: "対応する交通系ICカードではありません。")
                        return
                    }
                    tag.readWithoutEncryption(serviceCodeList: [Data([0x8B, 0x00])], blockList: [Data([0x80, 0x00])]) { [weak self] status1, status2, blocks, error in
                        DispatchQueue.main.async { [weak self] in
                            guard let self = self, self.isActive(session: session, requestID: id) else { return }
                            guard tag.currentSystemCode == Data([0x00, 0x03]) else {
                                self.finish(session: session, requestID: id, status: "unsupported", errorMessage: "対応する交通系ICカードではありません。")
                                return
                            }
                            guard error == nil, status1 == 0, status2 == 0, blocks.count == 1, let balance = Self.decodeBalance(blocks[0]) else {
                                self.finish(session: session, requestID: id, status: "failure", errorMessage: "残高を読み取れませんでした。")
                                return
                            }
                            self.finish(session: session, requestID: id, status: "success", balance: balance)
                        }
                    }
                }
            }
        }
    }

    private func isActive(session: NFCTagReaderSession, requestID: String) -> Bool {
        return self.session === session && self.requestID == requestID
    }

    private func finish(session: NFCTagReaderSession, requestID: String, status: String, balance: Int? = nil, errorMessage: String? = nil) {
        guard isActive(session: session, requestID: requestID) else { return }
        self.session = nil
        self.requestID = nil
        reading = false
        deliver(requestID: requestID, status: status, balance: balance)
        if let errorMessage = errorMessage {
            session.invalidate(errorMessage: errorMessage)
        } else {
            session.alertMessage = "読み取りが完了しました。"
            session.invalidate()
        }
    }

    static func decodeBalance(_ block: Data) -> Int? {
        guard block.count == 16 else { return nil }
        return Int(block[11]) | (Int(block[12]) << 8)
    }

    private func deliver(requestID: String, status: String, balance: Int? = nil) {
        var result: [String: Any] = ["requestId": requestID, "status": status]
        if let balance = balance { result["balance"] = balance }
        guard let data = try? JSONSerialization.data(withJSONObject: result), let json = String(data: data, encoding: .utf8) else { return }
        webView.evaluateJavaScript("window.readerResult(\(json))")
    }
}
