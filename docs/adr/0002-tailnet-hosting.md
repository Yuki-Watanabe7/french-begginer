# ADR 0002: Mac 停止中も iPhone から学習できる本番の置き場所

2026-12-31 · [#239](https://github.com/Yuki-Watanabe7/french-begginer/issues/239) · [運用計画 #209](https://github.com/Yuki-Watanabe7/french-begginer/issues/209)

**所有者判断は保留。** 本人が外出先から回答・復習できるようにする方針は承認済み。所有者は比較案を残し、方式、費用上限、個人データの保存先を後日決める。現行の[家庭内運用と公開教材の方針（ADR 0001）](0001-local-lan-and-remote-readonly-hosting.md)を継続する。

## どこで動かすか

第一候補は **さくらの VPS 石狩 2 GB、月払い 1,738 円**。自宅の電源・回線に依存せず、既存の画面、API、SQLite を仮想サーバー 1 台で動かせる。個人データを自宅で管理したい場合は、手持ちの別の PC を常時起動できるか確認してから選ぶ。いずれも所有者が OS とアプリを保守する。

| 候補 | Mac 停止中の学習 | 月額増分と前提 | 学習履歴を一元管理する場所・更新・停止 |
|---|---|---|---|
| 石狩の仮想サーバー | 可。自宅停電中も携帯回線で利用可 | 税込 1,738 円。仮想 3 コア、メモリー 2 GB、SSD 100 GB、転送従量費 0 円 | 旧環境への書き込みを止め、検査した DB を移す。再起動後は同じディスクで再開。解約・ホスト喪失に備え手元にコピーを残す |
| 既存 Mac に本人用の入口を追加 | 不可。スリープ中も停止 | サーバー追加 0 円。仮に増分 10 W × 720 時間 × 31 円/kWh なら月約 223 円 | 既存本番があればそのまま使える。OS 更新や Docker の再起動、スリープ設定に依存 |
| 自宅の別の Linux 機を常時起動 | 可。停電・宅内回線断で外出先から利用不可 | 流用できれば機器代 0 円。仮に 5〜15 W なら同条件で月約 112〜335 円。新規購入なら本体・SSD 代が別途必要 | 内蔵ディスクへ同じ移行。所有者が機器の故障対応、更新と停電後の自動起動を担う |

家庭内は既存回線の定額内と仮定した。消費電力・電力単価は比較用の仮定。常時稼働機の有無は未確認。どの案でもホスト停止中は学習を中断し、別 DB に書き込まない。公開版は最後に配った教材の閲覧だけを続けられる。

### 石狩案の費用と契約条件

- 2026-12-31 に確認した[月払い料金](https://vps.sakura.ad.jp/specification/)と[転送条件](https://vps.sakura.ad.jp/feature/)を使用。初期費用 0 円。標準 SSD に DB と音声キャッシュを収め、独自ドメイン・追加ディスク・有料バックアップは各 0 円。年換算 **20,856 円**。1 GB は月 880 円だが、ビルド・音声取り込み・DB 更新時のメモリーに余裕を見て 2 GB を推す。合成データでメモリーと空き容量を測り、足りなければ再比較する。
- [最低利用期間](https://faq.sakura.ad.jp/s/article/000001230)は利用開始から 3 か月経過した月の末日まで。予算の目安として月額 4 か月分の **6,952 円** を見込む。初回請求額と最短終了日は申込時に確認する。[カード払いの試用](https://vps.sakura.ad.jp/flow/)は 2 週間で自動的に本登録へ移る。停止・削除後も[会員メニューで解約](https://manual.sakura.ad.jp/vps/support/service/contract-guide.html)し、終了日を確かめる。
- 本人の非商用利用で [Tailscale Personal](https://tailscale.com/pricing) のタグ付き端末 50 台の枠に仮想サーバー 1 台を追加できれば月額増分 0 円。既存の Market Analyzer で Personal の利用実績がある。契約前に Tailscale の管理画面で現プラン・残枠を、さくらの申込画面で石狩の在庫と請求額を確認する。
- **固定費上限の提案は月 2,000 円（税込）**。所有者が初月・毎月の請求と更新前の見積もりを確認し、超過見込みや有料枠が必要なら再判断する。読み上げ・文字起こし・教材抽出の外部 API は利用量に応じた別費用。初期検証ではキーを空にし、実利用前に送信範囲と予算を確認する。

## 本人専用の入口と一般公開の境界

Tailscale が作る私設ネットワーク（tailnet）に本人の iPhone と PC を登録し、家庭内外で同じ HTTPS URL を使う。図は石狩案。家庭内機でも同じ通信経路を使える。

```mermaid
flowchart TB
  client["本人の承認済み iPhone / PC"] -->|"tailnet 内 HTTPS 443"| serve
  subgraph host["専用 Linux ホスト 1 台"]
    serve["Tailscale Serve"] -->|"127.0.0.1:8080"| web["nginx 本人照合・React"]
    web -->|"/api/ と /health"| api["FastAPI 内部 8000"]
    api --> db[("SQLite 正本 1 個")]
    api --> cache["音声キャッシュ"]
  end
  api -->|"機能利用時の外向き HTTPS"| provider["外部 API"]
  db -->|"手動の整合コピー"| backup["本人の Mac"]
  approved["本人が全文と配布先を承認した一般教材"] --> pages["GitHub Pages"]
  public["一般の閲覧者"] -->|"閲覧だけ"| pages
```

1. **到達できる端末**。既存の本人用ネットワークを使う場合、所有者だけが専用タグを付与し、[端末承認](https://tailscale.com/docs/features/access-control/device-management/device-approval)と[通信許可ルール](https://tailscale.com/docs/reference/examples/grants)で本人の指定したタグなし iPhone・PC の Tailscale IP だけから専用タグの TCP 443 へ許可する。既存の全許可や重複する許可があれば解消するまで接続しない。端末交換時は旧端末を失効し、新端末を再承認する。管理用 SSH は本人の管理 PC だけに別途限定する。
2. **名前と証明書**。専用ノードの名前を固定し、MagicDNS と HTTPS を有効にする。URL は `https://<専用ノード名>.<tailnet名>.ts.net`。証明書の[公開台帳に名前が載る](https://tailscale.com/docs/how-to/set-up-https-certificates)ので個人名や教材名を避ける。[Serve](https://tailscale.com/docs/features/tailscale-serve) に取得・更新を任せ、ホスト上に登録状態と鍵を権限限定で保持する。再起動後の名前・証明書期限と更新を確認する。漏えい時は入口停止、端末登録・鍵・証明書の失効、再登録・再発行、拒否試験の順で復旧する。
3. **本人確認**。Serve は HTTPS を終端し、ブラウザーから渡された本人ヘッダーを除去して本人情報を付ける。ホスト内の信頼する Serve だけから受ける nginx で `Tailscale-User-Login` を本人と完全一致で照合する。画面、静的ファイル、API、ヘルスチェックのすべてで欠落・重複・不一致を拒否し、照合後は本人情報を除去する。本人確認はこの入口に集約する。ローカル管理者と同居プロセスを信頼できる専用機が前提。
4. **公開経路の遮断**。[本番 Compose](../../compose.production.yml) の `127.0.0.1:8080` を固定し、LAN 向け設定を外す。ホストの IPv4・IPv6 と Docker 転送規則で外部からの新規着信を閉じる。さくらの[パケットフィルター](https://manual.sakura.ad.jp/vps/network/packetfilter.html)は IPv4 だけが対象。公開 SSH、Funnel、公開トンネル、ルーターのポート転送は禁止。FastAPI の 8000 はコンテナ間限定、SQLite はファイルのみ。開発用ポートを閉じる。
5. **書き込みと有料 API**。[nginx](../../frontend/nginx/default.conf) の画面と API を同じ URL 配下に置く構成を使う。入口で Host を専用の完全修飾名に限定する。偽の転送ヘッダーを破棄し、検証済み Host を渡し、`FRENCH_ALLOWED_HOSTS` に登録する。[現行の検査](../../backend/app/api/request_guard.py)は HTTP も許すため、本人用経路では書き込み・有料処理に付く Origin をアプリの HTTPS URL と照合し、別サイトの要求を拒否する。書き込みは Origin と `Sec-Fetch-Site` が両方欠けても拒否。音声読み上げの GET は `X-French-Tutor-Request: 1` も必須。抽出・文字起こしとともに連打・多重実行を制限し、費用異常時は所有者がキーを無効化する。

[Market Analyzer の入口設計](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/adr/0018-private-market-analyzer-web-access.md)と[画面配信の設計](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/adr/0020-tailnet-hosted-market-analyzer-ui.md)から、本人照合、同一 URL、再起動時の証明書再利用を引き継ぐ。Market Analyzer は既存の AWS 上の API に画面を追加できた。本アプリでは API と DB を含めて新たに稼働させる費用を見積もった。専用機ではホストの Tailscale を維持し、アプリ更新時のノード再登録を避ける。共有候補は本人のネットワークと承認端末だけ。既存ルールへの影響は両アプリの許可・拒否試験で確認する。AWS の実行環境、権限、構成管理の状態、証明書、登録鍵、予算は独立させる。

入口の認可が失敗したら、画面も API も閉じる。Tailscale 停止中は外から使えず、DB はホストに残る。紛失時は所有者が端末の許可と登録を取り消し、再接続が拒否されることを確認する。[Serve の本人ヘッダー](https://tailscale.com/docs/features/tailscale-serve#identity-headers)を使えるため、アプリ独自のログイン画面を追加せずに運用できる。

## 保存と復旧

[本番用の起動スクリプト](../../scripts/production_compose.sh)で構成と環境ファイルを固定する。現行の [SQLite の保存手順](../operations/sqlite-backup-runbook.md)に従い、iPhone と PC の両方が読み書きするデータベース（正本）を一つに絞る。

石狩案では、所有者が教材原文、学習履歴、苦手情報、復習予定を含む SQLite と、再生成可能な読み上げ音声を事業者管理のディスクに置く。ホスト管理者や事業者の管理権限による閲覧リスクが残る。鍵と環境ファイルは所有者だけに制限し、入口・nginx・アプリのログから本文、クエリ（読み上げ原文を含む）、本人情報、秘密を除く。外部 AI を使うと対象の本文や音声が提供者にも送られる。承認した保存範囲を超える入力は扱わない。

1. **正本を決める**。所有者が既存本番・開発 DB の有無と引継ぎ元を確認する。移行先はローカルディスク上の専用ボリューム `french-production-tutor-data`、`/var/lib/french-tutor/tutor.db`。開発・試験用とボリュームを分け、書き込みは本番 backend 1 プロセスだけにする。通常起動は DB 欠落・権限不備で停止する。初めて空で始めると本人が決めた場合だけ `initialize-empty-volume` を使う。
2. **切り替える**。入口を閉じ、旧環境の書き込みを止める。旧本番は [production_backup.sh](../../scripts/production_backup.sh)、開発 DB は[移行手順](../operations/sqlite-backup-runbook.md)で整合コピーを作る。暗号化した経路で転送し、[production_restore.sh](../../scripts/production_restore.sh) で検査・復元する。起動時のスキーマ更新後、件数、直近の回答、復習予定を入口を閉じたまま照合して新ホストだけを書き込み可にする。検証失敗時は新側を止め、切替前の旧側だけを再開する。切替後の更新があれば旧側をそのまま再開せず、最新データを保全してから復旧する。
3. **バックアップと更新**。週末と更新・移設前に所有者が手動でバックアップを取り、検査済みの最新 1 件を本人の Mac の暗号化したディスクに保管する案。既定のコピーは平文なのでホスト上の一時コピーと差し替え前 DB の権限・削除時期も管理する。音声キャッシュは復元対象外。アプリの版と DB 形式を記録し、更新後に起動・履歴を確認する。形式に互換性があれば旧イメージに戻し、互換性がなければ書き込みを止めて更新前の DB と対応版を一緒に戻す。復元すると、コピーを取った後の回答は失われる。
4. **障害・終了**。所有者が OS、Docker、Tailscale とアプリを更新する。専用機や通信の停止中は利用を中断する。再起動時に DB の準備、入口の制限、HTTPS の応答を確認する。恒久停止時は入口を閉じ、必要なコピーを検証してから端末・鍵を失効し、保存データを削除して解約する。

公開版は[承認済み教材の配布手順](../operations/public-readonly-publishing.md)を継続する。個人 DB、バックアップ、鍵、ログを Git、CI、配布物に含めない。公開ページから本人専用 API への接続も設けない。

## 判断を記録する場所と後続作業

所有者が後日、**方式・月額上限と最低負担・正本とバックアップの保存先**を決めた時点で、この節に日付・判断根拠・採用案を記録する。採用時に ADR 0001 の家庭内ホスト固定、外出先の本人利用を閲覧に限る条件、クラウド移設と常駐費の前提を該当範囲だけ置き換え、以下の Issue に条件を反映する。契約、本番設定の適用、実データ移行は個別に承認を得る。

| 作業 | 開始条件と確認結果の記録先 |
|---|---|
| [#241 本人用の入口](https://github.com/Yuki-Watanabe7/french-begginer/issues/241) | 方式決定後、合成データで[家庭内手順](../operations/local-lan-runbook.md)の起動・停止と境界試験を拡張する。画面再読込、回答、音声・アップロード、証明書更新、再起動後の自動復帰を確認する。別ユーザー、同じ本人の許可外端末、失効端末、偽ヘッダー、別 Origin、公開 IP、内部ポートからの直接接続を拒否できることも試す |
| [#242 保存・更新](https://github.com/Yuki-Watanabe7/french-begginer/issues/242) | 方式決定後、#241 と並行して [SQLite 手順](../operations/sqlite-backup-runbook.md)に保存先、版、復元と巻き戻しを追記する。合成データで再作成・更新を検証し、入口と永続先の確認、本人の移行判断後に切り替える |
| [#224 日常利用の確認](https://github.com/Yuki-Watanabe7/french-begginer/issues/224) | 切替後に本人が自宅 Mac を止めて携帯回線の iPhone から回答し、PC でも同じ履歴・復習予定を確認する。実請求と拒否試験も照合する |
