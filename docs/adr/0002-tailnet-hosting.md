# ADR 0002: 自宅の Mac に本人専用の学習用 HTTPS 入口を追加する

2026-12-31 · [#239](https://github.com/Yuki-Watanabe7/french-begginer/issues/239) · [運用計画 #209](https://github.com/Yuki-Watanabe7/french-begginer/issues/209)

**採用決定（2026-12-31、所有者）**。毎月の追加費用を抑えるため、既存の Mac で本番アプリと学習履歴を管理する。本人が許可した iPhone と PC は、自宅でも外出先でも同じ HTTPS URL を開き、回答と復習予定を Mac に保存する。

**Mac の電源が切れている間やスリープ中は、本人用の学習は休止する。** Mac の起動に依存しない当初の優先条件（[#209](https://github.com/Yuki-Watanabe7/french-begginer/issues/209)）について、所有者は費用を優先して既存 Mac を選択した。Mac 停止中も [GitHub Pages の公開教材](../operations/public-readonly-publishing.md)は最後に承認した版を閲覧できる。回答の記録や後からの同期はできない。

[ADR 0001](0001-local-lan-and-remote-readonly-hosting.md) の家庭内 Mac、専用の本番構成、手動バックアップと公開教材の承認・分離を引き継ぐ。本人の外出先利用を閲覧に限る条件と、認証のない家庭内 HTTP を本番の入口にする条件を置き換える。ここで決めたのは運用方式。接続設定とデータの切り替えは後続作業で扱う。

## 費用と利用できる時間

| 項目 | 採用案の月額増分と判断条件 |
|---|---|
| ホスティングの新規固定費 | **上限 0 円**。既存の Mac・ストレージ・定額回線と [Tailscale の現契約](https://tailscale.com/pricing)の範囲内で運用する。AWS、VPS、有料ドメイン、追加端末の契約は不要。枠を超える場合は導入前に再判断する |
| 電気代 | 追加電力 10 W × 1 日 24 時間 × 30 日 ÷ 1,000 × 31 円/kWh で月約 **223 円**。既存の起動時間と重なる分は除く。比較用の仮定で、実測額や上限は未確定 |
| 外部 API | 読み上げ、文字起こし、教材抽出の従量費は別枠。合成データでの試験中はキーを空にする。利用前に送信範囲と予算を本人が確認する |

所有者は外出先で学習したい日に、出発前に Mac の電源とスリープ予定を確認し、iPhone から本人用 URL を開く。画面ロック中も Mac が起きていれば利用できる設計とする。毎回の学習開始時にターミナルを操作する手順は設けない。常時起動やスリープ設定の変更は前提にしない。

[家庭内の起動・復旧手順](../operations/local-lan-runbook.md)に従い、OS 再起動後は本人のログイン、Docker Desktop と Tailscale の起動、コンテナの復帰を確認する。Mac が起動していても、宅内回線の障害や Docker の停止で外からは利用できない。停止が日常の学習を妨げる場合は、後段の常時稼働案を費用とともに再検討する。

## 本人専用の入口と一般公開の境界

入口の実装は [#241](https://github.com/Yuki-Watanabe7/french-begginer/issues/241) で行う。現行の本番 nginx は Tailscale の本人確認に未対応。照合と接続拒否のテストに通るまで、既存の本番ポートを新たに転送しない。

Tailscale が作る本人用のネットワーク（tailnet）に接続した承認済み端末は、家庭内外で同じ HTTPS URL を使う。画面と API を同じ入口で提供する。

```mermaid
flowchart TB
  client["本人の承認済み iPhone / PC"] -->|"tailnet 内 HTTPS 443"| serve
  subgraph host["自宅の既存 Mac・起動中のみ"]
    serve["Tailscale Serve"] -->|"127.0.0.1:8080"| web["nginx 本人照合・React"]
    web -->|"/api/ と /health"| api["FastAPI 内部 8000"]
    api --> db[("本番用 SQLite・学習履歴の正本")]
    api --> cache["音声キャッシュ"]
    db -->|"手動で整合コピーを保存"| backup["本人の Mac・バックアップ用フォルダー"]
  end
  api -->|"機能利用時の外向き HTTPS"| provider["外部 API"]
  approved["本人が全文と配布先を承認した一般教材"] --> pages["GitHub Pages"]
  public["一般の閲覧者"] -->|"閲覧だけ"| pages
```

1. **端末とサービスを絞る**。Mac は既存の本人所有端末として使う。本人の指定したタグなし iPhone・PC からこの Mac の TCP 443 だけに[通信を許可](https://tailscale.com/docs/reference/examples/grants)する。[端末承認](https://tailscale.com/docs/features/access-control/device-management/device-approval)と本人照合を併用する。既存の全許可・より広い許可を点検し、意図しない端末が通る間は入口を開けない。既存 Mac の所属や他アプリの許可に影響するタグの付け替えは避ける。Web で学習できるのは承認した端末だけとし、Mac 本体はローカルで管理する。
2. **名前と証明書**。Mac の Tailscale 上の名前を固定し、端末名を引ける MagicDNS と HTTPS を使う。URL は `https://<node>.<tailnet>.ts.net`。証明書の[公開台帳に名前が載る](https://tailscale.com/docs/how-to/set-up-https-certificates)ため、実名や教材名を避ける。既存の名前・証明書・443 番が他サービスで使用中なら上書きせず、#241 で競合を解消する。[Serve](https://tailscale.com/docs/features/tailscale-serve) に証明書取得・更新を任せ、登録状態と鍵は Mac で管理する。[バックグラウンド設定](https://tailscale.com/docs/reference/tailscale-cli/serve)の再起動後の復帰、証明書の更新と失効時の取得し直しを確認する。
3. **本人照合**。Serve が HTTPS を終端し、クライアントの本人ヘッダーを除去して認証済みの情報を付ける。nginx が `Tailscale-User-Login` を本人のログイン名と完全一致で照合し、欠落・重複・不一致なら画面・静的ファイル・全 API を拒否する。照合後は本人情報を除去する。ホストのローカルプロセスはヘッダーを偽装できるため、本人管理の Mac と信頼するプロセスを前提にする。コンテナ内の生存確認は外部から利用できない経路に分ける。
4. **直接接続を閉じる**。[本番 Compose](../../compose.production.yml) の待ち受けを `127.0.0.1:8080` に固定する。LAN アドレスへのバインド、IPv6 経由の迂回、Funnel、公開トンネル、ルーターのポート転送は禁止。FastAPI の 8000 はコンテナ内の通信だけに使う。SQLite はファイルで保持する。開発用の Vite と本番を分ける。
5. **書き込みと有料 API**。[nginx](../../frontend/nginx/default.conf) の画面と API を同じ URL 配下に置く構成を使う。入口で Host をこの Mac の証明書に対応する完全修飾名に限定する。偽の転送ヘッダーを破棄し、検証済み Host を渡し、`FRENCH_ALLOWED_HOSTS` に登録する。[現行の検査](../../backend/app/api/request_guard.py)は HTTP も許すため、本人用経路では書き込み・有料処理に付く Origin をアプリの HTTPS URL と照合し、別サイトの要求を拒否する。書き込みは Origin と `Sec-Fetch-Site` が両方欠けても拒否。音声読み上げの GET は `X-French-Tutor-Request: 1` も必須。抽出・文字起こしとともに連打・多重実行を制限し、費用異常時は所有者がキーを無効化する。

[Market Analyzer の入口設計](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/adr/0018-private-market-analyzer-web-access.md)と[画面配信の設計](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/adr/0020-tailnet-hosted-market-analyzer-ui.md)を参考に、本人照合と同一 URL の配信を採り入れる。Market Analyzer と共有するのは本人のネットワークと認証済み端末の範囲に限る。サーバー名、証明書、接続許可と鍵を各アプリで分け、PAP の本番リソース、登録鍵、実行権限、構成管理の状態は分離する。両方で許可・拒否を再検査する。

入口の認可が失敗したら、画面も API も閉じる。Tailscale 停止中は外から使えず、DB は Mac に残る。紛失時は所有者が端末の許可と登録を取り消し、再接続が拒否されることを確認する。[Serve の本人ヘッダー](https://tailscale.com/docs/features/tailscale-serve#identity-headers)を使えるため、アプリ独自のログイン画面を追加せずに運用できる。

**停止と通信断**。計画停止では本アプリの Serve の転送を止め、接続拒否を確認してから本番サービスを止める。他の配信を一括リセットしない。復帰後に DB の準備と本人照合を確かめる。通信断で回答の保存結果が不明な場合は、再送する前に同じ履歴を読み直す。学習履歴を別端末や公開版へ一時保存しない。

## 保存と復旧

[本番用の起動スクリプト](../../scripts/production_compose.sh)で構成と環境ファイルを固定する。現行の [SQLite の保存手順](../operations/sqlite-backup-runbook.md)に従い、iPhone と PC の両方が読み書きするデータベース（正本）を一つに絞る。 [家庭内の LAN 公開手順](../operations/local-lan-runbook.md)は従来方式の記録として残し、本人専用の入口では localhost の設定だけを使う。

教材本文、回答履歴、苦手情報、復習予定を含む SQLite の正本と、再生成できる読み上げ音声を既存 Mac に置く。開発 DB、合成データ、個人用の本番を分ける。鍵と環境ファイルは本人だけが読めるようにし、ログに本文、読み上げ原文を含むクエリ、本人情報、認証情報を残さない。外部 AI 機能を使うと、対象の本文や音声が提供者に送られる。

1. **既存データを確認する**。所有者が引継ぎ元を確認する。保存先は既存の本番ボリューム `french-production-tutor-data` の `/var/lib/french-tutor/tutor.db`。本番がある場合はそれをそのまま使い、入口の追加に伴う DB の複製・移設を避ける。ボリュームの取り違え、DB の欠落、書き込み権限の不備では起動を止める。履歴を引き継がず初めて空で始めると本人が決めた場合だけ `initialize-empty-volume` を使う。
2. **引継ぎが必要な場合**。開発用などにだけ必要な履歴がある場合は #242 で本人が移行元を指定する。入口を閉じ、旧側の書き込み停止、整合コピー、[復元](../../scripts/production_restore.sh)、件数・直近の回答・復習予定の照合を行う。検証後に新側だけを使う。失敗時は新側を止めて旧側を再開する。切替後に回答が増えた場合は新しい履歴の保全を優先する。
3. **更新前にコピーする**。所有者が手動で [production_backup.sh](../../scripts/production_backup.sh) を実行し、検査済みのコピーを同じ Mac の `~/FrenchTutorBackups` に保管する。既定のコピーは平文。ファイルの権限、ディスクの保護と空き容量を確認する。Mac の故障・紛失時は正本とコピーを同時に失いうる。復元時には最後のコピーより後の回答を失いうる。読み上げ音声は再生成できる。
4. **更新・復旧する**。所有者が OS、Docker、Tailscale とアプリを保守する。入口を閉じて書き込みを止め、アプリの版と DB 形式を記録して更新する。DB 形式が旧版に対応すれば旧イメージへ戻せる。互換性がなければ、更新前の DB と対応する版を一緒に復元する。スリープ復帰時はコンテナの状態、DB、Tailscale、本人の HTTPS 接続と履歴を確認して再開する。

公開版は[承認済み教材の配布手順](../operations/public-readonly-publishing.md)を継続する。個人 DB、バックアップ、鍵、ログを Git、CI、配布物に含めない。公開ページから本人専用 API への接続も設けない。

## 実装と受入の条件

| 作業 | 既存手順を使って確認すること |
|---|---|
| [#241 本人用の入口](https://github.com/Yuki-Watanabe7/french-begginer/issues/241) | 合成データで Mac の起動・停止、Serve の永続設定、更新、本人照合、Host・Origin と有料 API の境界を確認する。家庭内手順の LAN 公開を省き、Wi-Fi と携帯回線、未承認端末と Tailscale 未接続、端末紛失時の失効、サービス再起動を試す |
| [#242 保存・更新](https://github.com/Yuki-Watanabe7/french-begginer/issues/242) | #241 と並行して合成データで外部ボリュームの再利用、空 DB の作成拒否、コンテナ再作成、整合コピーと復元、更新の巻き戻しを確認する。実データの切替は本人の確認と入口・保存先の検証後に限る |
| [#224 日常利用の確認](https://github.com/Yuki-Watanabe7/french-begginer/issues/224) | Mac 稼働中に iPhone の家庭内 Wi-Fi と携帯回線から回答し、PC で履歴と復習予定を照合する。Mac の停止・スリープ中は書き込めず、公開済み教材を閲覧できること、復帰後は同じ正本で続けられることを確認する。実費と復帰に必要だった操作も記録する |

方式の採用は #239 に記録する。実装、端末登録、本番設定の変更、実データの切替と実機受入は各作業で検証する。追加支出、外部への保存、公開範囲の拡大は事前に本人の判断を得る。

## 比較した代替案

Mac を起動したままにできず、外出先から学習履歴を更新できない日が増えたら、常時稼働案を再比較する。金額は選定時点の比較値。新規契約や課金枠の追加は個別に判断する。

| 候補 | Mac 停止中の学習 | 月額増分と前提 | 学習履歴を一元管理する場所・更新・停止 |
|---|---|---|---|
| 石狩の仮想サーバー | 可。自宅停電中も携帯回線で利用可 | 税込 1,738 円。仮想 3 コア、メモリー 2 GB、SSD 100 GB、転送従量費 0 円 | 旧環境への書き込みを止め、検査した DB を移す。再起動後は同じディスクで再開。解約・ホスト喪失に備え手元にコピーを残す |
| 自宅の別の Linux 機を常時起動 | 可。停電・宅内回線断で外出先から利用不可 | 流用できれば機器代 0 円。仮に 5〜15 W なら同条件で月約 112〜335 円。新規購入なら本体・SSD 代が別途必要 | 内蔵ディスクへ同じ移行。所有者が機器の故障対応、更新と停電後の自動起動を担う |
| **採用** 既存 Mac に本人用の入口を追加 | 不可。スリープ中も停止 | サーバー追加 0 円。仮に増分 10 W × 720 時間 × 31 円/kWh なら月約 223 円 | 既存本番があればそのまま使える。OS 更新や Docker の再起動、スリープ設定に依存 |
| 石狩の仮想サーバー | 可。自宅停電中も携帯回線で利用可 | 税込 1,738 円。仮想 3 コア、メモリー 2 GB、SSD 100 GB、転送従量費 0 円 | 旧環境への書き込みを止め、検査した DB を移す。再起動後は同じディスクで再開。解約・ホスト喪失に備え手元にコピーを残す |

家庭内は既存回線の定額内と仮定した。消費電力・電力単価は比較用の仮定。常時稼働機の有無は未確認。どの案でもホスト停止中は学習を中断し、別 DB に書き込まない。公開版は最後に配った教材の閲覧だけを続けられる。

### 石狩案の費用と契約条件

- 2026-12-31 に確認した[月払い料金](https://vps.sakura.ad.jp/specification/)と[転送条件](https://vps.sakura.ad.jp/feature/)を使用。初期費用 0 円。標準 SSD に DB と音声キャッシュを収め、独自ドメイン・追加ディスク・有料バックアップは各 0 円。年換算 **20,856 円**。1 GB は月 880 円だが、ビルド・音声取り込み・DB 更新時のメモリーに余裕を見て 2 GB を推す。合成データでメモリーと空き容量を測り、足りなければ再比較する。
- [最低利用期間](https://faq.sakura.ad.jp/s/article/000001230)は利用開始から 3 か月経過した月の末日まで。予算の目安として月額 4 か月分の **6,952 円** を見込む。初回請求額と最短終了日は申込時に確認する。[カード払いの試用](https://vps.sakura.ad.jp/flow/)は 2 週間で自動的に本登録へ移る。停止・削除後も[会員メニューで解約](https://manual.sakura.ad.jp/vps/support/service/contract-guide.html)し、終了日を確かめる。

### AWS に移す場合

独立ホストのうち AWS では Lightsail と専用の追加ディスクが第一候補だった。アプリを常駐させる費用に加え、OS の保守、個人データのクラウド保存と、サーバー交換時のディスクの付け替えが必要になる。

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

**AWS を再検討する場合の分担**。PAP の [構成の所有ルール](https://github.com/Yuki-Watanabe7/personal-analytics-platform/blob/main/docs/aws-state-ownership.md)に合わせ、本アプリ専用の構成管理ファイルと状態記録（Terraform state）、実行権限、イメージ保管先、ログを用意する。PAP との直接統合は任意。まずこのリポジトリで変更案の検査と復旧手順を管理し、所有者が更新と請求確認を担う。後から統合する場合も、共有ネットワークの変更は PAP 側で別途審査する。Market Analyzer と同じタスクに入れると、メモリー不足や更新で両方が停止し、学習データの権限も混在するため避ける。

**見直す目安**。Lightsail と EC2（t4g.small）の差は月 9.35 USD。例えば保守時間を 1 時間 3,000 円、1 USD を 150 円と仮定すると、EC2 で月約 28 分の作業を減らせれば税別の差額に見合う。実際に月何回の配備・手動復旧が発生したかを確認する。管理 PC を介さずに配備したい場合や、他アプリと同じ画面でログ・異常通知を追う必要がある場合は **EC2 と EBS** を優先する。どちらも所有者が OS を更新する。

同じ AWS アカウントを使うなら、請求通知は共用し、アプリ別のタグで増分を追う。稼働確認ではホストの状態に加え、予定していたイメージと稼働版の一致、API 応答、DB の準備、前回の更新結果を確認する。PAP の稼働確認コマンドは ECS のタスクや配備履歴を参照するため、Lightsail は当初このアプリの手順で確認する。本人が毎月 OS の更新と通知先を確認し、ディスク不足や起動失敗時は入口を閉じて復旧する。

### AWS で SQLite の履歴を保持する条件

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

### Lightsail のディスクを交換・復旧するとき

1. [追加ディスク](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-faq-block-storage.html)を[本体と同じ区画](https://docs.aws.amazon.com/cli/latest/reference/lightsail/create-disk.html)に作る。暗号化を確認し、DB とジャーナルが入るディレクトリごと固定の場所へマウントする。DB の入ったディスクだけをアプリ更新と本体削除から独立して保持する。音声キャッシュは本体側に置き、再生成を許容する。
2. 現行 Compose の外部ボリュームは名前だけでは保存先を保証できない。追加ディスク上のディレクトリを既存名の Docker ボリュームに結び付ける。ディスクの識別子・マウント先と所有権を確認後、既存 DB を検査してから本番サービスを自動起動する。Docker が先にアプリを再起動しないようにする。欠落・取り違え時は停止し、空ディレクトリへの書き込みを防ぐ。
3. サーバー交換時は旧ホストの自動再起動と書き込みを止め、DB を閉じてディスクを外す。同じ区画に作った新ホストに取り付け、DB・復習予定を照合してから入口を戻す。別の区画や事業者へ移すときは検査済みの整合コピーを使う。ディスクの取り外し失敗時は二重起動させない。
