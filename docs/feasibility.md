# 交通系IC・電子マネー残高確認の実現可能性

調査日：2026年12月17日。実装・実機読取は未実施。

## 結論

物理カードの残高確認は、Windowsでは対応USBリーダーとローカル補助ソフト、iPhoneではCore NFC対応のネイティブ補助アプリを組み合わせる案が現実的です。単独の汎用Webサイトだけで全カードを読めるとは言えません。[ChromeのWeb NFC仕様説明](https://developer.chrome.com/docs/capabilities/nfc)はNDEFに限定され、必要なNFC-Fの低レベルI/Oは対象外と明記しています。ただし、Sonyの特定リーダー向けWebサービスは存在するため、あらゆるブラウザ経由の読取が不可能という意味ではありません。

## 対応見込み

「可能性あり」は当該製品・サービスでの実績を意味し、この新規アプリの動作保証ではありません。実装可能と宣言するには、システムコード、利用可能なサービス、認証要否、残高の符号化と提供条件、機種別の通信方法、実カードによる残高一致の確認が必要です。

| 対象 | Windows | iPhone | 判断と根拠 |
|---|---|---|---|
| 物理Suica・PASMO・ICOCAなど交通系 | 可能性あり | 可能性あり | [Sony SFCard Viewer Web版](https://www.sony.co.jp/Products/felica/consumer/app/sfcardviewer_web.html)は指定交通系カードの残高確認を明記。JR東日本の[ビューカードアプリ](https://www.jreast.co.jp/card/servicelist/viewcardapp)もSuica付きカードの読取を案内。自作アプリの個別カード・リーダー対応は未検証。 |
| 物理楽天Edy | 未検証 | 可能性あり | [楽天Edy公式](https://edy.rakuten.co.jp/howto/iphone/app/inquiry/)は公式iPhoneアプリによる物理カード残高確認を案内し、楽天IDログインを求める。これは独自アプリでの無認証・オフライン読取の証明ではない。 |
| 物理WAON | 未検証 | 未検証 | [WAON公式iPhoneアプリ案内](https://www.waon.net/iphone/)の検索結果は存在するが本文取得は403。独自アプリからの残高サービスの権限・仕様は未確認。 |
| 物理nanaco | 未検証 | 未検証 | [nanaco公式の残高確認案内](https://www.nanaco-net.jp/howto/balance_tel.html)はレシート・会員メニュー・ATM等を案内。独自アプリからの残高サービスの権限・仕様は未確認。 |
| 同じiPhone内のWallet上のカード | 本構成では非対応 | 本構成では非対応 | 外部の物理カードをかざす読取と異なり、同一端末内のWallet残高を当サイト・Core NFCアプリが取得できる根拠はない。[JR東日本](https://www.jreast.co.jp/id/appsuica/use/sf/chk_account.html)はWalletやSuicaアプリでの確認を案内。 |

Suica以外の個別カードや電子マネーを一括保証しない。事業者の規約・承認、技術情報・SDKの利用条件を確認し、暗号鍵や認証が必要な領域を迂回しない。[Appleのタグ読取API](https://developer.apple.com/documentation/corenfc/nfctagreadersession)には決済関連のアプリケーションIDの選択制限もあり、これを個別FeliCaシステムの可否と混同せず確認する。

## 最小構成

1. **共通画面**：日本語の1画面。読取開始、残高、状態・明確なエラーを表示。履歴・チャージ・会員登録・サーバー保存は初期対象外。
2. **Windows**：localhost上の補助ソフトがWindows [PC/SC](https://learn.microsoft.com/en-us/windows/win32/secauthn/smart-card-and-reader-access-functions)を使ってリーダーを列挙し、対応機種固有のコマンド経路を通じて許可された読取のみ実行。PC/SCの存在だけでは任意機種のFeliCaパススルーを保証しない。候補の[Sony RC-S300](https://www.sony.co.jp/Products/felica/consumer/products/RC-S300.html)はFeliCaとWindowsに対応し、Windows初期設定にはメーカーのドライバーが必要。対象1機種のドライバー/APIとFeliCaコマンドの経路を事前検証する。
3. **iPhone**：同じ画面素材をネイティブアプリのローカルWebViewに同梱し、ユーザー操作によってCore NFCを起動。アプリ内ブリッジでカード種別と残高だけを画面へ返す。Safari単独ではなくアプリ内で完結し、他社アプリから自動的に残高を受け取れるとは想定しない。[NFCFeliCaTag](https://developer.apple.com/documentation/corenfc/nfcfelicatag)には平文読取APIがあるが、個々のカードのサービスへのアクセス権を保証しない。

Appleは[タグ読取権限と使用目的の説明](https://developer.apple.com/documentation/corenfc/nfctagreadersession)を要求し、FeliCa検出にはInfo.plistに対象の具体的なシステムコードを指定、ワイルドカード不可と[説明](https://developer.apple.com/videos/play/wwdc2019/715/)しています。NFC対応端末とiOS 13以降のCore NFC FeliCa APIが必要ですが、アプリの最低OSや端末対応は実機で決定します。

## 配布・既存の代替手段

- 個人端末での独自iPhoneアプリ試験には通常macOS上のXcode、Apple Account、実機への署名・プロビジョニングが必要。[Apple](https://developer.apple.com/help/account/membership/program-enrollment/)は一般的な個人端末へのインストールに有料加入不要と説明する一方、NFC capabilityが当該無料チームで付与可能かは今回検証できていない。App Store配布には[有料Apple Developer Program](https://developer.apple.com/programs/whats-included/)と審査が必要。Macの利用可能性も未確認。
- すぐ使えるWindows向けの公式代替は[Sony SFCard Viewer Web版](https://www.sony.co.jp/Products/felica/consumer/app/sfcardviewer_web.html)。RC-S300とChrome/Edgeに対応し、交通系残高を表示。RC-S380は非対応で別のViewer 2を案内。対応機種・ドライバーと利用条件を確認する。独自サイトへの残高連携は確認できていない。
- iPhoneの公式代替は[楽天Edyのカード用アプリ](https://edy.rakuten.co.jp/howto/iphone/app/inquiry/)や、対象会員向け[ビューカードアプリ](https://www.jreast.co.jp/card/servicelist/viewcardapp)。いずれも対象・ログイン条件に注意。他社の[App Store掲載例](https://apps.apple.com/jp/app/id6738582848)も交通系の対応をうたうが、オフラインとの説明と広告・トラッキングに関する自己申告が併記されているため、プライバシーを独立検証できていない。既存アプリは独自サイトとの連携を保証しない。

## 安全性と段階的検証

- 初期設定は読取専用。書込・チャージ・任意コマンド転送のAPIは作らず、残高以外のID・履歴を保存・ログ出力しない。外部送信は既定で行わない。
- 当初案：Windows補助ソフトはループバック限定、厳密なHost・Origin検証と、利用者の明示操作によるトークンのペアリングを提案した。現在の実装は同一オリジンの画面がセッショントークンを取得する方式であり、**明示的なペアリングは未実装**。詳細と限界はREADMEを参照。XSS・悪意ある同一ユーザープロセスは別途脅威として扱う。
- MVPはまず交通系の1種類、1機種のWindowsリーダーと、対応iPhone 1台による実カード検証から開始。既知残高と比較し、未接続・カードなし・未対応・通信失敗を区別。カード別仕様・権限・実機照合が通ったものだけ順次対応表を更新。テスト用ダミー値は実機成功として表示しない。

## このWindows環境の確認結果と次の判断

- `ver`：Windows 10.0.26300.10251。`where node` / `node --version`：Node.js v26.13.0。`where dotnet` / `dotnet --list-sdks`：実行ファイルはあるがSDKは検出されず、`dotnet --list-runtimes`では.NET 10.0.1ランタイムのみ。
- `sc query SCardSvr`：Smart CardサービスはRUNNING。サービス稼働はリーダー・カードの存在を意味しない。PnP照会を試みたが実行結果を得られず、接続リーダーの有無は不明。USB機器やカードへの通信は行っていない。
- `where xcodebuild` / `where swift`：PATH上に見つからず。このWindows環境からmacOS/Xcodeや別端末の所有・利用可能性は判定できない。iPhone、カード、リーダー、署名、ドライバー、実カード読取は未確認。
- 実装に進む際の必要な判断：iPhone試験用Mac/Xcodeと署名可能なAppleアカウントを確保できるか、また入手・利用可能なFeliCa対応リーダーと物理カードを何にするか。購入・有料加入・ドライバー導入・署名・公開は承認なしに行わない。
