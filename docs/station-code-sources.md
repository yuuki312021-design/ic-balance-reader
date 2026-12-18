# 駅コード表の出典調査（結論: 同梱可能な表は見つからず、駅名表示は未実装）

調査日: 2026-12-18。目的は、交通系ICの履歴に記録される地域コード・線区コード・駅順コード（サイバネ駅コード）から駅名を引く表を、ライセンスが明記され再配布が許される形で本アプリに同梱すること。

| 候補 | 内容 | ライセンス状況 | 判定 |
| --- | --- | --- | --- |
| [furugori/ekicode](https://github.com/furugori/ekicode) `ekicode.csv` | サイバネ駅コード表。「IC SFCard Fan」氏の収集データを基にしたと記載 | リポジトリにライセンスなし（GitHub APIで `license: null`）。元データの利用条件も不明（元サイトは参照不能） | 不可 |
| [SolidX/SuicaTools](https://github.com/SolidX/SuicaTools) `StationCode.csv` | 「鉄道ファンがリバースエンジニアリングした古いCSVダンプ」と自称 | リポジトリにライセンス表示なし、出所も不明 | 不可 |
| [soltia48/suica-viewer](https://github.com/soltia48/suica-viewer) `assets/station_codes.csv` | 同形式の駅コード表（約6,900行） | リポジトリ全体はMIT。ただしCSVの出所・元データの権利に関する記載がなく、上記の無ライセンス表と同系統に見える。下流のMIT表示は上流の権利を付与できない | 出所不明のため不可 |
| [iebb/card-stations](https://github.com/iebb/card-stations) | 各種ICの駅コード目録 | 日本のFeliCa駅コードは「No upstream grant recorded; not relicensed」と明記（再許諾なし）。物理駅データのみCC BY-SA 4.0 | 不可 |
| [Seo-4d696b75/station_database](https://github.com/Seo-4d696b75/station_database)、駅データ.jp | 駅・路線のオープンデータ | CC BY-SA 4.0 など。ただし独自の駅コードで、IC内部のサイバネコードとの対応表を含まない | 引き当てに使えない |
| 日本鉄道サイバネティクス協議会（JREA）の公式コード表 | コードの制定元 | 公開・再配布の許諾を確認できず | 不可 |

結論: IC内部コードから駅名への対応表で、ライセンスが明記され再配布が許されるものは確認できませんでした。データはコピーしていません。許諾が確認できる表（例: 鉄道事業者や表の作成者による明示的な再配布許諾）が見つかるまで、履歴の駅名表示は実装しません。
