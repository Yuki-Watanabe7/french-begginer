# ADR 0002: Mac 停止中も iPhone から学習できる本番の置き場所

2026-12-31 · [#239](https://github.com/Yuki-Watanabe7/french-begginer/issues/239) · [運用計画 #209](https://github.com/Yuki-Watanabe7/french-begginer/issues/209)

**方式・費用上限・保存先は保留。** 本人が外出先から回答・復習できるようにする方針は承認済み。現行の[家庭内運用と公開教材の方針（ADR 0001）](0001-local-lan-and-remote-readonly-hosting.md)を継続する。

## どこで動かすか

**第一候補は AWS 東京の Lightsail 1 台と、学習履歴（SQLite）用の追加ディスク。** 月額は税別約 13.00 USD。Mac を起動せずに学習でき、既存の本番構成をほぼそのまま使える。サーバーを交換するときも学習履歴のディスクを付け直せる。

比較したのは AWS 東京（`ap-northeast-1`）で 1 人が常時利用する場合。全案で Mac 停止中も利用できる。1 台の停止・更新中は学習を中断できること、障害時に最後のバックアップ以降の回答を失いうることを前提にした。表はアプリ全体を新設するときの月額増分。

| 案 | 月額 USD | 学習履歴をどこに置くか | 他のアプリも含めた運用への影響 |
|---|---:|---|---|
| **Lightsail + 追加ディスク** | **13.00** | 追加ディスクに SQLite を置き、仮想マシン交換時に再接続する | 既存の Compose と本人用の入口を活用。OS 更新、配備と監視の手順が 1 台分増える。障害対応はこのアプリだけで完結する |
| **EC2 + EBS**（仮想マシンと永続ディスク） | **22.35** | 学習履歴専用の暗号化ディスク。交換時は同じゾーンで再接続 | 権限、配備、監視を AWS の共通手順に寄せやすい。ホスト保守と Arm 向けイメージの検証が必要。複数アプリで同じ手順を使う見込みがあれば再評価 |
| **ECS on EC2**（専用ホストにコンテナを配置） | **26.44** | ホストに付けた EBS を 1 タスクにだけ渡す | コンテナの配備・状態確認を既存方式に近づけられる。ホスト保守に加え、ディスクのあるマシンへの配置制約と入替順を管理する |
| **ECS/Fargate + EFS**（サーバー管理を AWS に任せ、共有ファイルを利用） | **18.02** | 共有ディスク上の SQLite を仮定した比較値。書き込みの排他制御に追加開発が必要 | サービスの更新・監視を最も揃えやすい。更新中の二重書き込み防止と障害試験の責任がアプリに残るため見送り |
| **ECS/Fargate + RDS PostgreSQL** | **38.56** | 単一ゾーンの専用 DB に移行 | OS 保守を減らせるが、DB の移植・権限・更新・復旧手順が増える。複数台で同時に書き込む必要が出たら再検討 |

### 複数アプリの更新・監視・復旧をどう揃えるか

複数アプリの AWS 構成、リリース、稼働確認を管理する Personal Analytics Platform（PAP）の手順を評価した。Market Analyzer では既存の API に本人用の入口と画面を追加し、Mac 停止中の iPhone 利用まで確認した。フランス語アプリには本番の API サーバーも必要なので、入口だけの増分で比較すると過小になる。[PAP #228](https://github.com/Yuki-Watanabe7/personal-analytics-platform/issues/228) と [#297](https://github.com/Yuki-Watanabe7/personal-analytics-platform/pull/297)、[運用手順](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/operations.md)と 2026-12-31 の実機確認記録を参照した。

| 作業 | 共通化するもの | Lightsail での担当と追加作業 | EC2・ECS に寄せるときの差 |
|---|---|---|---|
| インフラ管理 | Terraform で構成を記述し、変更予定を保存して承認済みの差分だけを適用する。利用目的のタグで請求を追う | 本アプリ側でサーバー・ディスク・着信規則とその管理記録を所有する。ディスク削除を通常更新から除外 | EC2 は既存ネットワークを参照する案も可能。共有側で変更が必要なら影響と撤去方法を PAP 側で別途審査する |
| 配備 | GitHub の一時認証（OIDC）、イメージ保管庫 ECR の検査、イメージを一意に示す digest、承認した版への復帰 | 公開リポジトリには本番権限を渡さない。保護した発行処理が個人データと環境ファイルを除いた本番イメージだけを専用 ECR に送る。管理 PC で検査済みの版を一時認証で取得し、ハッシュを照合して Tailscale 経由で転送する。サーバーに AWS の長期キーを置かない | EC2 は専用の実行権限で ECR から取得でき、Systems Manager で更新を自動化しやすい。ECS はタスク定義と配備・復帰処理を流用しやすい |
| 監視・復旧 | 費用、稼働版、起動状態、失敗時の戻し方を同じ観点で確認する | Lightsail の状態異常をメール通知。ホストで 5 分ごとに DB の読み書き可否・空き容量・画面応答を検査し、異常時はローカルに記録。アプリ単体の異常はホストの通知だけでは分からない。更新後は本人端末から HTTPS と履歴を確認する | EC2 は CloudWatch とSystems Manager（更新・遠隔操作）、ECS はコンテナの健康状態と配備履歴を活用。PAP の稼働確認コマンドには新しい対象と検査の追加が必要 |
| 接続 | 本人照合、非公開 HTTPS、拒否試験と携帯回線での確認を再利用 | 専用 Linux ホストに Serve を常駐させ、更新でアプリだけを交換する | Fargate はタスク交換ごとに端末登録、旧端末整理、名前と証明書の再利用を扱う。既存の入口の許可パスとメソッドは本アプリの書き込み・音声に合わせて見直す |

**推奨する分担**。PAP の [構成の所有ルール](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/aws-state-ownership.md)に合わせ、本アプリ専用の構成管理ファイルと状態記録（Terraform state）、実行権限、イメージ保管先、ログを用意する。PAP との直接統合は任意。まずこのリポジトリで変更案の検査と復旧手順を管理し、所有者が更新と請求確認を担う。後から統合する場合も、共有ネットワークの変更は PAP 側で別途審査する。Market Analyzer と同じタスクに入れると、メモリー不足や更新で両方が停止し、学習データの権限も混在するため避ける。

**見直す目安**。Lightsail と EC2（t4g.small）の差は月 9.35 USD。例えば保守時間を 1 時間 3,000 円、1 USD を 150 円と仮定すると、EC2 で月約 28 分の作業を減らせれば税別の差額に見合う。実際に月何回の配備・手動復旧が発生したかを確認する。管理 PC を介さずに配備したい場合や、他アプリと同じ画面でログ・異常通知を追う必要がある場合は **EC2 と EBS** を優先する。どちらも所有者が OS を更新する。

同じ AWS アカウントを使うなら、請求通知は共用し、アプリ別のタグで増分を追う。稼働確認ではホストの状態に加え、予定していたイメージと稼働版の一致、API 応答、DB の準備、前回の更新結果を確認する。PAP の稼働確認コマンドは ECS のタスクや配備履歴を参照するため、Lightsail は当初このアプリの手順で確認する。本人が毎月 OS の更新と通知先を確認し、ディスク不足や起動失敗時は入口を閉じて復旧する。

### SQLite の正本を引き継ぐ条件

このアプリは SQLite のファイルに回答・復習予定を保存する。ここでは「アプリの新版を出した後も、最後に保存した回答から再開できること」を判断基準とする。ディスクが残っても誤操作・破損には備えられないので、復元用のコピーも確保する。

- **仮想マシン案**。本体を消しても残る別ディスクを同じデータセンター区画（Availability Zone）内で 1 台に接続する。Lightsail は追加ディスク、EC2 は削除時に保持する暗号化 EBS を使う。書き込み元を止めてから取り外し、同じ区画の新ホストで再接続する。区画障害中は復帰を待つか、旧側を隔離して手元のコピーから復旧する。
- **ECS on EC2**。ホストが管理するディスクのパスをコンテナに渡す。配置を 1 台に固定し、旧タスクの終了確認後に新タスクを起動する。一時的に停止を許す。別の空ホストに自動で逃がすと履歴が分岐する。
- **Fargate**。タスクの一時領域は交換で消える。[ECS サービスが管理する EBS](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ebs-volumes.html) は毎回新規に作られ、タスク終了時に消える。既存ボリュームの再接続はできない。手動バックアップを毎回戻すと、最後のコピーより後の回答を失う。
- **共有ファイルを使う場合**。低頻度の定期処理では書き込みを一つに絞りやすい。Web では回答、教材登録、復習状態の更新と配備が重なる。実行数 1 でも更新中に旧・新タスクが並ぶことがある。[EFS のファイルロック](https://docs.aws.amazon.com/efs/latest/ug/features.html)と [SQLite のネットワーク越しの注意点](https://www.sqlite.org/useovernet.html)を踏まえ、全書き込みとスキーマ更新の排他制御、旧タスク停止の保証、通信断・強制終了・復旧試験が必要になる。[WAL モード](https://www.sqlite.org/wal.html)にも同一ホストの制約がある。現状の [SQLite 接続](../../backend/app/persistence/db.py)と[起動時の検査](../../backend/app/persistence/production.py)だけでその保証はできない。
- **PostgreSQL へ移す場合**。履歴・復習状態の移行、同時更新、スキーマ更新とバックアップの見直しが必要。SQLite 維持を条件とする今回の範囲を超える。

### 東京での月額試算

2026-12-31 に AWS 料金表と Price List API の東京単価を照合した。通貨は USD、税別、無料試用・割引なし。月 730 時間、Linux 1 台または常時稼働タスク 1 個。公開 IPv4 1 個は外向き通信にだけ使う。ロードバランサー、NAT Gateway、独自ドメインを追加しない。Mac に手動で整合コピーを置く前提で、クラウドのバックアップ費は 0。費用は合計後に小数第 2 位へ丸めた。

| 内訳 | 算定根拠 |
|---|---|
| [Lightsail](https://aws.amazon.com/lightsail/pricing/) | [IPv4 付き Linux](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html) 2 GB、2 vCPU、SSD 60 GB、転送 3 TB で月 12。追加 SSD 8 GB × 0.10、イメージ保管 0.20 を加算。[標準の状態監視と通知](https://aws.amazon.com/lightsail/faq/)を使用 |
| [EC2](https://aws.amazon.com/ec2/pricing/on-demand/) | 2 GB の t4g.small（Arm）0.0216/時。既存の配備方式に合わせる x86 の t3.small は 0.0272/時。[gp3](https://aws.amazon.com/ebs/pricing/) は起動用 16 GB と DB 用 8 GB で 24 × 0.096。[公開 IPv4](https://aws.amazon.com/vpc/pricing/) は 730 × 0.005。ECS on EC2 は [ECS の追加管理料がない方式](https://aws.amazon.com/ecs/pricing/)で t3.small を使い、同じディスクと IPv4 を計上する。両案に下記の保管・監視費を加算。CPU クレジットの追加購入なしを想定 |
| [Fargate](https://aws.amazon.com/fargate/pricing/) | 画面・API・入口を同じ Linux/x86 タスクで動かす。730 × (0.25 vCPU × 0.05056 + 1 GB × 0.00553 + IPv4 0.005) と保管・監視費で **17.55**。更新時の一時重複と、負荷試験で必要になる増量は別途。既存クラスター利用時も計算・IP は増える |
| [EFS](https://aws.amazon.com/efs/pricing/) または [RDS](https://aws.amazon.com/rds/postgresql/pricing/) | EFS は Standard 1 GB × 0.36 と読み書き各 1 GB × 各単価 0.04、0.07 で **0.47**。RDS は PostgreSQL db.t4g.micro 730 × 0.025 と gp3 20 GB × 0.138 で **21.01**。いずれも単純比較のため追加のバックアップ、ゾーン間転送、DB 移行作業を除く |
| 保管・監視 | 全案に [ECR](https://aws.amazon.com/ecr/pricing/) 2 GB × 0.10。EC2・ECS に [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/) のログ取り込み 0.3 GB × 0.76、保管 0.15 GB × 0.033、標準アラーム 2 件 × 0.10 を計上。合計 **0.63**。監視の無料枠は差し引かない |

[Lightsail の転送](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-faq-data-transfer-allowance.html)は送受信が枠を消費し、東京で超過した対象の外向き転送は 0.14/GB。EC2・Fargate はアカウント合算の外向き無料枠に収まると仮定した。画像取得や音声利用も含めて既存アプリと合算し、枠を超える場合は再計算する。OS 停止中も [Lightsail は削除まで課金](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-frequently-asked-questions-faq-billing-and-account-management.html)される。データディスクも削除まで残る。

**予算の確認**。仮に 1 USD = 150 円、税 10% なら Lightsail の増分は月 14.30 USD 相当（2,145 円）。石狩案で仮置きした月 2,000 円を超える。AWS アカウントを共用するときは、所有者が全体の月末予測に、次の満額稼働月との差額、本アプリの税込増分、転送・為替の予備費を加えて上限と照合する。予測に含まれる費用は二重に足さない。初月と翌月はアプリ別の実績を確認する。上限に収まる見込みを確認してから作成する。

### AWS 以外の比較候補

円建ての定額を優先する場合は石狩、個人データを自宅に置く場合は手持ちの常時稼働機を比較対象に残す。AWS 以外の事業者と契約する場合は、請求先、障害連絡先、ファイアウォールと監視手順も増える。

| 候補 | Mac 停止中の学習 | 月額増分と前提 | 学習履歴を一元管理する場所・更新・停止 |
|---|---|---|---|
| 石狩の仮想サーバー | 可。自宅停電中も携帯回線で利用可 | 税込 1,738 円。仮想 3 コア、メモリー 2 GB、SSD 100 GB、転送従量費 0 円 | 旧環境への書き込みを止め、検査した DB を移す。再起動後は同じディスクで再開。解約・ホスト喪失に備え手元にコピーを残す |
| 既存 Mac に本人用の入口を追加 | 不可。スリープ中も停止 | サーバー追加 0 円。仮に増分 10 W × 720 時間 × 31 円/kWh なら月約 223 円 | 既存本番があればそのまま使える。OS 更新や Docker の再起動、スリープ設定に依存 |
| 自宅の別の Linux 機を常時起動 | 可。停電・宅内回線断で外出先から利用不可 | 流用できれば機器代 0 円。仮に 5〜15 W なら同条件で月約 112〜335 円。新規購入なら本体・SSD 代が別途必要 | 内蔵ディスクへ同じ移行。所有者が機器の故障対応、更新と停電後の自動起動を担う |

家庭内は既存回線の定額内と仮定した。消費電力・電力単価は比較用の仮定。常時稼働機の有無は未確認。どの案でもホスト停止中は学習を中断し、別 DB に書き込まない。公開版は最後に配った教材の閲覧だけを続けられる。

### 石狩案の費用と契約条件

- 2026-12-31 に確認した[月払い料金](https://vps.sakura.ad.jp/specification/)と[転送条件](https://vps.sakura.ad.jp/feature/)を使用。初期費用 0 円。標準 SSD に DB と音声キャッシュを収め、独自ドメイン・追加ディスク・有料バックアップは各 0 円。年換算 **20,856 円**。1 GB は月 880 円だが、ビルド・音声取り込み・DB 更新時のメモリーに余裕を見て 2 GB を推す。合成データでメモリーと空き容量を測り、足りなければ再比較する。
- [最低利用期間](https://faq.sakura.ad.jp/s/article/000001230)は利用開始から 3 か月経過した月の末日まで。予算の目安として月額 4 か月分の **6,952 円** を見込む。初回請求額と最短終了日は申込時に確認する。[カード払いの試用](https://vps.sakura.ad.jp/flow/)は 2 週間で自動的に本登録へ移る。停止・削除後も[会員メニューで解約](https://manual.sakura.ad.jp/vps/support/service/contract-guide.html)し、終了日を確かめる。

### 各案の予算に共通する条件

- 本人の非商用利用で [Tailscale Personal](https://tailscale.com/pricing) のタグ付き端末 50 台の枠に仮想サーバー 1 台を追加できれば月額増分 0 円。既存の Market Analyzer で Personal の利用実績がある。契約前に Tailscale の管理画面で現プラン・残枠を、さくらの申込画面で石狩の在庫と請求額を確認する。
- 所有者が毎月の請求と更新前の見積もりを確認し、超過見込みや有料枠が必要なら再判断する。読み上げ・文字起こし・教材抽出の外部 API は利用量に応じた別費用。初期検証ではキーを空にし、実利用前に送信範囲と予算を確認する。

## 本人専用の入口と一般公開の境界

Tailscale が作る私設ネットワーク（tailnet）に本人の iPhone と PC を登録し、家庭内外で同じ HTTPS URL を使う。図は Lightsail 案。EC2 と家庭内機でも同じ通信経路を使える。

```mermaid
flowchart TB
  client["本人の承認済み iPhone / PC"] -->|"tailnet 内 HTTPS 443"| serve
  subgraph host["AWS 東京 Lightsail 1 台・公開ポートなし"]
    serve["Tailscale Serve"] -->|"127.0.0.1:8080"| web["nginx 本人照合・React"]
    web -->|"/api/ と /health"| api["FastAPI 内部 8000"]
    api --> db[("追加 SSD 8 GB 上の SQLite")]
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
4. **公開経路の遮断**。[本番 Compose](../../compose.production.yml) の `127.0.0.1:8080` を固定し、LAN 向け設定を外す。ホストの IPv4・IPv6 と Docker 転送規則で外部からの新規着信を閉じる。Lightsail の[着信規則](https://docs.aws.amazon.com/lightsail/latest/userguide/understanding-firewall-and-port-mappings-in-amazon-lightsail.html)は IPv4 と IPv6 の両方から公開許可を外す。管理経路は本人の管理 PC からの Tailscale 経由に限定し、初期作成・再構築時の既定ルールも事前に確認する。作成直後から着信を閉じられない場合は、空の受信規則を事前に指定できる EC2 を選ぶ。EC2 と Fargate は公開サブネットでセキュリティグループの外部受信許可を 0 件とし、PAP の既存サービスへの通信も許可しない。公開 SSH、Funnel、公開トンネル、ルーターのポート転送は禁止。FastAPI の 8000 はコンテナ間限定、SQLite はファイルのみ。開発用ポートを閉じる。
5. **書き込みと有料 API**。[nginx](../../frontend/nginx/default.conf) の画面と API を同じ URL 配下に置く構成を使う。入口で Host を専用の完全修飾名に限定する。偽の転送ヘッダーを破棄し、検証済み Host を渡し、`FRENCH_ALLOWED_HOSTS` に登録する。[現行の検査](../../backend/app/api/request_guard.py)は HTTP も許すため、本人用経路では書き込み・有料処理に付く Origin をアプリの HTTPS URL と照合し、別サイトの要求を拒否する。書き込みは Origin と `Sec-Fetch-Site` が両方欠けても拒否。音声読み上げの GET は `X-French-Tutor-Request: 1` も必須。抽出・文字起こしとともに連打・多重実行を制限し、費用異常時は所有者がキーを無効化する。

[Market Analyzer の入口設計](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/adr/0018-private-market-analyzer-web-access.md)と[画面配信の設計](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/adr/0020-tailnet-hosted-market-analyzer-ui.md)を参考に、本人照合と同一 URL の配信を採り入れる。本人用ネットワークと承認端末を共用する場合も本アプリの識別タグ、ホスト名、登録鍵、証明書、端末の登録状態を分ける。既存アプリの許可・拒否が変わらないことを両方で試験する。

入口の認可が失敗したら、画面も API も閉じる。Tailscale 停止中は外から使えず、DB はホストに残る。紛失時は所有者が端末の許可と登録を取り消し、再接続が拒否されることを確認する。[Serve の本人ヘッダー](https://tailscale.com/docs/features/tailscale-serve#identity-headers)を使えるため、アプリ独自のログイン画面を追加せずに運用できる。

## 保存と復旧

### Lightsail のディスクを交換・復旧するとき

1. [追加ディスク](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-faq-block-storage.html)を[本体と同じ区画](https://docs.aws.amazon.com/cli/latest/reference/lightsail/create-disk.html)に作る。暗号化を確認し、DB とジャーナルが入るディレクトリごと固定の場所へマウントする。DB の入ったディスクだけをアプリ更新と本体削除から独立して保持する。音声キャッシュは本体側に置き、再生成を許容する。
2. 現行 Compose の外部ボリュームは名前だけでは保存先を保証できない。追加ディスク上のディレクトリを既存名の Docker ボリュームに結び付ける。ディスクの識別子・マウント先と所有権を確認後、既存 DB を検査してから本番サービスを自動起動する。Docker が先にアプリを再起動しないようにする。欠落・取り違え時は停止し、空ディレクトリへの書き込みを防ぐ。
3. サーバー交換時は旧ホストの自動再起動と書き込みを止め、DB を閉じてディスクを外す。同じ区画に作った新ホストに取り付け、DB・復習予定を照合してから入口を戻す。別の区画や事業者へ移すときは検査済みの整合コピーを使う。ディスクの取り外し失敗時は二重起動させない。

### SQLite を維持する案で共通の手順

[本番用の起動スクリプト](../../scripts/production_compose.sh)で構成と環境ファイルを固定する。現行の [SQLite の保存手順](../operations/sqlite-backup-runbook.md)に従い、iPhone と PC の両方が読み書きするデータベース（正本）を一つに絞る。

AWS 案は東京、さくらの VPS 案は石狩、家庭内案は自宅に本人用データを置く。対象は教材原文、学習履歴、苦手情報、復習予定を含む SQLite と、再生成可能な読み上げ音声。クラウドを選ぶとホスト管理者や事業者の管理権限による閲覧リスクが残る。鍵と環境ファイルは所有者だけに制限し、入口・nginx・アプリのログから本文、クエリ（読み上げ原文を含む）、本人情報、秘密を除く。Tailscale の端末登録情報・証明書の管理情報、請求情報と外部 AI への送信には東京以外での処理がありうる。外部 AI を使うと対象の本文や音声が提供者にも送られる。承認した保存範囲を超える入力は扱わない。

1. **正本を決める**。所有者が既存本番・開発 DB の有無と引継ぎ元を確認する。移行先はローカルディスク上の専用ボリューム `french-production-tutor-data`、`/var/lib/french-tutor/tutor.db`。開発・試験用とボリュームを分け、書き込みは本番 backend 1 プロセスだけにする。通常起動は DB 欠落・権限不備で停止する。初めて空で始めると本人が決めた場合だけ `initialize-empty-volume` を使う。
2. **切り替える**。入口を閉じ、旧環境の書き込みを止める。旧本番は [production_backup.sh](../../scripts/production_backup.sh)、開発 DB は[移行手順](../operations/sqlite-backup-runbook.md)で整合コピーを作る。暗号化した経路で転送し、[production_restore.sh](../../scripts/production_restore.sh) で検査・復元する。起動時のスキーマ更新後、件数、直近の回答、復習予定を入口を閉じたまま照合して新ホストだけを書き込み可にする。検証失敗時は新側を止め、切替前の旧側だけを再開する。切替後の更新があれば旧側をそのまま再開せず、最新データを保全してから復旧する。
3. **バックアップと更新**。週末と更新・移設前に所有者が手動でバックアップを取り、検査済みの最新 1 件を本人の Mac の暗号化したディスクに保管する案。既定のコピーは平文なのでホスト上の一時コピーと差し替え前 DB の権限・削除時期も管理する。音声キャッシュは復元対象外。アプリの版と DB 形式を記録し、更新後に起動・履歴を確認する。形式に互換性があれば旧イメージに戻し、互換性がなければ書き込みを止めて更新前の DB と対応版を一緒に戻す。復元すると、コピーを取った後の回答は失われる。
4. **障害・終了**。所有者が OS、Docker、Tailscale とアプリを更新する。仮想サーバーや通信の停止中は利用を中断する。再起動時に DB の準備、入口の制限、HTTPS の応答を確認する。恒久停止時は入口を閉じ、必要なコピーを検証してから端末・鍵を失効し、保存データを削除して解約する。

公開版は[承認済み教材の配布手順](../operations/public-readonly-publishing.md)を継続する。個人 DB、バックアップ、鍵、ログを Git、CI、配布物に含めない。公開ページから本人専用 API への接続も設けない。

## 判断を記録する場所と後続作業

AWS を選ぶ場合は、配備を管理 PC 経由で行えるか、共通基盤に変更が必要か、正本を東京に、バックアップを本人の Mac に置けるかも確認する。導入前に DB と更新前のコピーが 8 GB に収まることを確かめる。追加容量・有料監視・別の保管先が必要なら再見積もりする。

所有者が後日、**方式・税込月額上限と契約時の負担・正本とバックアップの保存先**を決めた時点で、この節に日付・判断根拠・採用案を記録する。採用時に ADR 0001 の家庭内ホスト固定、外出先の本人利用を閲覧に限る条件、クラウド移設と常駐費の前提を該当範囲だけ置き換え、以下の Issue に条件を反映する。契約、本番設定の適用、実データ移行は個別に承認を得る。

| 作業 | 開始条件と確認結果の記録先 |
|---|---|
| [#241 本人用の入口](https://github.com/Yuki-Watanabe7/french-begginer/issues/241) | 方式決定後、合成データで[家庭内手順](../operations/local-lan-runbook.md)の起動・停止と境界試験を拡張する。入口の停止・稼働異常の通知、配備版の照合、画面再読込、回答、音声・アップロード、証明書更新、再起動後の自動復帰を確認する。別ユーザー、同じ本人の許可外端末、失効端末、偽ヘッダー、別 Origin、公開 IP、内部ポートからの直接接続を拒否できることも試す |
| [#242 保存・更新](https://github.com/Yuki-Watanabe7/french-begginer/issues/242) | 方式決定後、#241 と並行して [SQLite 手順](../operations/sqlite-backup-runbook.md)に保存先、版、復元と巻き戻しを追記する。合成データでディスク未接続・取り違え時の起動拒否、交換後の履歴、更新失敗時の復元を検証し、入口と保存先の確認、本人の移行判断後に切り替える |
| [#224 日常利用の確認](https://github.com/Yuki-Watanabe7/french-begginer/issues/224) | 切替後に本人が自宅 Mac を止めて携帯回線の iPhone から回答し、PC でも同じ履歴・復習予定を確認する。実請求と拒否試験も照合する |
