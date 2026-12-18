# のこり — ICカード残高確認

Windows PCとSony RC-S300で、交通系ICカード（ICOCA等）の残高と利用履歴を読み取って表示するローカルアプリです。

> **非公式・無保証:** 本ソフトウェアは非公式で、Sony・JR各社・交通系ICの事業者とは無関係です。無保証で提供され、利用は自己責任です。履歴の種別判定などは非公式の公開資料に基づく推定です。表示は公式の券売機・利用明細で必ず照合してください。

## 必要なもの

- Windows 10/11
- [Node.js](https://nodejs.org/) 22以上（開発・テストはNode.js 26で実施。外部パッケージのインストールは不要）
- Sony RC-S300（USB接続のNFCリーダー）
- Sony「NFCポートソフトウェア」（RC-S300のドライバーを含む。[Sonyの製品ページ](https://www.sony.co.jp/Products/felica/consumer/products/RC-S300.html)から入手）

## ダウンロード

GitHubのリポジトリページで「Code」→「Download ZIP」を選び、任意の場所に展開します。展開先のフォルダーを以下では「ダウンロードしたフォルダー」と呼びます。

## 対応状況

- **対応:** 交通系ICカード（ICOCA等）の残高と利用履歴（最大20件）の表示。Windows + Sony RC-S300 + 交通系ICカードの組み合わせで、開発者が実機で、駅の券売機表示との一致を確認済みです（残高）。利用履歴は券売機表示などとの照合を行っていません。他の環境・カードは保証しません。
- **未対応:** iPhone（Walletのカード）、Edy・WAON・nanaco、駅名表示（履歴は駅コードを表示しません）。`ios/` のSwiftソースは未ビルド・未検証の参考実装です。

## プライバシー

カード情報の外部送信、残高・履歴・カードIDの保存、カードへの書き込みは行いません（読み取り専用）。通信は同じPC内（127.0.0.1）に限られます。

## 使い方（Windows）

1. RC-S300をPCに接続し、交通系ICカードをリーダーに置きます。
2. コマンドプロンプトで、ダウンロードしたフォルダーへ移動します。

   ```cmd
   cd ダウンロードしたフォルダーのパス
   ```

3. サーバーを起動します。

   ```cmd
   node windows\server.js
   ```

4. 表示された `http://127.0.0.1:ポート/`（起動時にコマンドプロンプトへ表示されるURL）を同じPCのブラウザーで開き、「カードを読み取る」を押します。
5. 終了するときはコマンドプロンプトで Ctrl+C を押します。

「リーダー未検出」と表示された場合は、RC-S300の接続とSony NFCポートソフトウェアのインストール・状態を確認してください。`index.html` を直接開いた静的プレビューではカードを読み取れません。上記のコマンドでサーバーを起動してください。

補助サーバーは127.0.0.1のランダムポートに限定し、Host・Origin・Fetch Metadataと起動ごとのセッショントークンを検査します。トークンは同一オリジンのページが取得し、URLやログには載せません。利用者による明示的なペアリングは実装していません。これらの制限は同一ユーザーの悪意あるローカルプロセスやページ内スクリプトの侵害を防ぐものではありません。

通信方式は[nfctap-pcsc](https://github.com/yufunagi/nfctap)のPC/SC透明セッション実装（MITライセンス表記は `windows/LICENSE-nfctap-MIT.txt`）、[PC/SC Switch Protocolの公開資料](https://www.acs.com.hk/en/download-manual/6402/API-ACR1252U-1.17.pdf)、[SonyのFeliCa仕様](https://www.sony.net/Products/felica/business/tech-support/data/card_usersmanual_2.3e.pdf)を参照しています。ICOCAを含む残高ブロックの解説は[実装事例](https://qiita.com/DonabeA10/items/23d045a62de57c74cb88)を参照。読取のサービスコード `008B`、ブロック0、残高の11・12バイト（リトルエンディアン）は[公開解説](https://qiita.com/treastrain/items/d54ef2c2abbcd40fb9f1)を参考にしています。

## 利用履歴（Windows・読み取り専用）

残高に続けて、履歴サービス `090F`（固定）のブロック0〜19（最大20件、4ブロックずつ5回のRead Without Encryption）を読み、残高の下に新しい順で表示します。書込・チャージ系コマンドや、外部からサービスコード・コマンドを指定する経路はありません。履歴の取得に失敗しても残高は表示し、履歴欄に取得できない旨を出します。

デコード仕様（1ブロック16バイト、いずれも非公式の公開解説に基づく推定で、公式仕様ではありません）:

- バイト0: 機器種別、バイト1: 処理種別。処理種別 `01/04/05/06/0D/0F` を「運賃支払」、`02/14/15/1F` を「チャージ」、`46/4A/4B/C6/C7` または機器種別 `C7/C8` を「物販」、それ以外を「その他」とします。
- バイト4-5（ビッグエンディアン）: 日付。上位7bitが2000年からの年、次の4bitが月、下位5bitが日。暦として不正な日付のブロックは除外します。
- バイト10-11（リトルエンディアン）: 利用後残高。
- 増減額: 直後（1つ古い）ブロックの残高との差。直後のブロックが無い・除外された最古の件は「増減不明」と表示します。
- 全バイトが0の空ブロックは除外します。駅コードは表示せず、ライセンス確認が済むまで扱いません。

出典: [nfcpy-suica-sample](https://github.com/m2wasabi/nfcpy-suica-sample/blob/master/suica_read.py)（履歴サービス `0x090F`・最大20件・16バイトブロック）、Sonyの[FeliCaカードユーザーズマニュアル](https://www.sony.net/Products/felica/business/tech-support/data/card_usersmanual_2.3e.pdf)（Read Without Encryptionの形式）。日付・種別コード・残高の各バイト位置と種別コードの意味は、Suica履歴を解説する非公式コミュニティ資料に基づく推定で、この実装での公式一覧による裏付けはありません。表示は公式の利用明細と照合してください。

履歴・残高・カードIDはログやファイルに出力せず、ブラウザの `localStorage` 等にも保存しません。応答はIDmを含まず `Cache-Control: no-store` で返します。

## テストとビルド

```cmd
npm test
npm run build
```

`ios/` のSwiftソースと `ios/BalanceDecoderTests.swift` は未ビルド・未実行で、iPhoneでの動作は未検証です。

## ライセンス

MIT（[LICENSE](LICENSE)参照）。第三者由来の部分（[nfctap](https://github.com/yufunagi/nfctap)を参考にした通信方式）は `windows/LICENSE-nfctap-MIT.txt` を参照してください。
