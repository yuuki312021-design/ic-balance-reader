# RC-S300 調査メモ

2026-12-18。初期調査時点の記録です。その後、PC/SC透明セッション方式を実装し、接続されたカードから実データ応答を確認しました。開発者が実機で、表示残高が駅の券売機表示と一致することを確認済みです（残高）。利用履歴は未照合です。

## 確認できたこと

- [SonyのRC-S300製品情報](https://www.sony.co.jp/Products/felica/consumer/products/RC-S300.html)はWindows、FeliCa、公式SFCard Viewerによる交通系残高確認を案内し、Windowsの初期設定にはNFCポートソフトウェアが必要としています。
- 第三者による[Windows 11・RC-S300のPC/SC事例](https://qiita.com/yamaokunousausa/items/4cded2f1e4fbf40b30b3)は、平文サービス008Bの選択 `FF A4 00 01 02 8B 00` とブロック0の読取 `FF B0 00 00 00` による交通系残高を示しています。別の[RC-S300・ICOCA事例](https://qiita.com/DonabeA10/items/23d045a62de57c74cb88)も同じコマンドと残高の11・12バイトを示します。これらはSony公式のサービス仕様や、このプログラムの実機成功の証明ではありません。
- [SonyのFeliCaマニュアル](https://www.sony.net/Products/felica/business/tech-support/data/card_usersmanual_2.3e.pdf)によれば1枚のカードは複数のシステムを持てます。PC/SCの一般的なFeliCa ATRやサービス008Bの選択だけで、選択中のシステムが交通系0003であることは確認できていません。別の電子マネーのデータを交通系残高として誤表示しないため、システムの選択・検証を省略した上記2コマンドだけの実装は採用していません。
- [nfctap-pcsc](https://crates.io/crates/nfctap-pcsc)はMITまたはApache-2.0で、RC-S300のWindows実機検証と、PC/SC透明セッションでのシステム指定Polling・平文ブロック読取を説明しています。ただし当環境にはRust/Cargoがなく、ライブラリ導入、Windowsドライバー下の実行、0003の選択から008B読取までの一貫動作は今回検証できていません。[別のMIT実装](https://github.com/tanakamasayuki/EspUsbHost/blob/main/examples/Ccid/EspUsbHostCcidFelicaIdm/Rcs300Protocol.hpp)はRC-S300の透明セッションとPollingを説明しますが、ESP32のUSB通信の例であり、Windows PC/SCへそのまま移植できると保証するものではありません。
- RC-S300について[WebUSBの実例](https://sakura-system.com/archives/2970)もありますが、作者は一部を推測と明示しており、ソフトウェアの再掲を禁止しています。利用条件とWindowsのドライバー競合を未確認のままコピーせず、一般的なWeb NFCまたはWebUSB対応を仮定しません。

## 開発環境での非破壊確認

`powershell.exe -NoProfile -NonInteractive -File windows\check-rcs300.ps1` は `usb_detected_pcsc_error_80100069` を返しました。USB VID 054C・PID 0DC8または0DC9に一致する接続済みデバイスとRC-S300名のPC/SCリーダーを検出しました。`0x80100069` はMicrosoftの[SCARD_W_REMOVED_CARD](https://github.com/microsoft/win32metadata/blob/main/generation/WinSDK/RecompiledIdlHeaders/um/SCardErr.h)です。カードが利用可能な状態とは確認できず、残高やカードIDは取得していません。列挙結果として他のUSB機器名やシリアル番号は出力していません。

## 未完了と次の確認

このプロジェクトではWindowsの交通系読取経路を実装しました。交通系システム0003のPolling後、同じ透明セッションで008Bブロック0を読みます。RC-S300とカードで実データ応答を確認し、開発者が実機で残高が駅の券売機表示と一致することを確認済みです。利用履歴は未照合です。実装の詳細と起動方法はREADMEを参照してください。電子マネーと同じiPhone内のWalletは未対応です。

次に、利用履歴を公式の利用明細などと照合します。iPhoneアプリは引き続き未ビルド・未署名です。ドライバーの導入・交換、管理者操作、公開は行っていません。
