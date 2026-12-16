# インフラ・環境（元：②）
> 引き継ぎドキュメント（2026-12-07更新）から、内容を変えずに切り出したもの。未整理のため、古い記述や、チャット運用が前提の記述が残っている。Claude Codeで作業しながら、不要な部分を削っていく。
> 本番・ステージングのリソース名。パスワードやトークンは書かない。

## ② インフラ・環境

| 項目 | 値 |
|---|---|
| ドメイン | japansleevesystem.com |
| ECSクラスター | myapp-cluster |
| ECSサービス | prod-service-v2 |
| タスク定義 | myapp-task:27（2026-12-16時点。昇格のたびに増える。Node 24。イメージのタグ faaedefee7ce779fe10ca511c52428217739e52a。1つ前は myapp-task:26／イメージ 4b2e10adc371214e4380566bc5745d6b5f2926cd）（cpu 256／memory 2048。2026-10-02に512MBから変更） |
| ECR | 936533876784.dkr.ecr.ap-northeast-1.amazonaws.com/myapp |
| リージョン | ap-northeast-1 |
| Aurora endpoint | japan-sleeve-db.cluster-cmzckh6dcmpn.ap-northeast-1.rds.amazonaws.com |
| DB user/name | postgres / postgres |
| Secrets Manager ID | rds!cluster-4f38e7d4-3d5f-46f3-ab87-0b4410c7459d |
| | S3バケット | japan-sleeve-system-files-936533876784（証憑管理のファイルは voucher/、規程は voucher/regulations/ の下。経理精算の添付は eapp/accounting/＜伝票ID＞/、規定等のPDFは eapp/regulations/ の下（どちらも、ファイル名の前に、推測できない乱数を付ける）。バージョン管理は未設定：2026-10-29 に get-bucket-versioning の結果が空だったことを確認。変更していない） |
| ローカルプロジェクト | ~/Downloads/myapp/japan-sleeve-system/ |
| ローカルDB | postgresql://postgres:postgres@localhost:5432/japan_sleeve_db（本番と非同期、本番確認はブラウザで） |
| ログ | /ecs/myapp-task |
| GitHubリポジトリ | cr8one/myapp（非公開、こちらからログ直接参照不可） |
| テストアカウント | 削除済み（2026-12-07。本番・ステージングとも） |
| 本番アカウント | admin@example.com（パスワードは変更済み。ここには書かない） |
| CloudFront ID | E1CTGKHCRQDSYC |
| ALB ARN | arn:aws:elasticloadbalancing:ap-northeast-1:936533876784:loadbalancer/app/prod-alb/52b0eba1017e69a5（idle_timeout: 120秒に変更済み） |
| CloudFrontオリジンタイムアウト | OriginReadTimeout/OriginKeepaliveTimeout: 60秒に変更済み（デフォルト30秒から） |
| ECSサービス healthCheckGracePeriodSeconds | 60秒（2026-08-14対応） |
| ALBターゲットグループ prod-tg | HealthCheckTimeoutSeconds 10秒（2026-08-19）、間隔15秒・正常3回・異常4回、登録解除の待ち 60秒（2026-12-06変更） |
| Aurora 削除保護 | 有効（2026-12-06）。暗号化はなし（既存DBには後付け不可） |
| ステージング URL | https://staging.japansleevesystem.com（CloudFrontを通らず、ALBに直接。Route 53 の A（エイリアス）。証明書は ACM 4e5a6e57-b0db-497b-bb74-342f327ec56c） |
| ステージング ECS | myapp-cluster の staging-service／タスク定義 myapp-staging-task／ログ /ecs/myapp-staging-task／タスクロール ecsTaskRole-myapp-staging |
| ステージング ALB | staging-alb／ターゲットグループ staging-tg（本番と同じヘルスチェック値）／WAF staging-waf（本番myapp-wafのルールをコピー） |
| ステージング セキュリティグループ | ALB sg-062d3fc9309b5df93（443を全体に開放）／ECS sg-0a3a8be07b5c15689／DB sg-0e4bb1c17817bcea2（ECSからのみ） |
| ステージング DB | japan-sleeve-db-staging（本番Auroraのクローン、2026-12-06時点のデータ。0.5〜4ACU、削除保護なし）。endpoint：japan-sleeve-db-staging.cluster-cmzckh6dcmpn.ap-northeast-1.rds.amazonaws.com／シークレット：rds!cluster-249cd39a-57c0-4d0a-b2fb-d216239353c9（本番とは別のパスワード） |
| ステージングの環境変数 | AUTH_URL・AUTH_SECRET は、ステージング専用。SMTP_HOST=localhost、SMTP_USER/PASS=disabled（メールは送れない）。PRINSER_BRIDGE_* は未設定（連携は使えない） |
| ステージングの S3 | 本番バケットを読み取り専用で参照（アップロード・削除は失敗する）。バケット名は src 内の64ファイルに直接書かれている |
| ECSタスクのメモリ ｜ 2048MB（2026-10-02に変更。deploy-staging.yml と promote-production.yml は、タスク定義の最新リビジョンを元に、イメージのタグだけを差し替えた新しいリビジョンを登録する（メモリなどの手動変更は引き継がれる）。deploy.yml は手動実行のみで、使わない（「Auroraパスワードローテーション対応」の節の追記を参照））」
| 変更手順は、describe-task-definition でJSONに保存→メモリを変更→register-task-definition→update-service --task-definition の順。JSONにはSMTPのパスワードなどが含まれるので、作業後に必ず削除する。

AWS CLIリマインダー：常に`--no-cli-pager`を付ける。Secret IDの`!`はzshでシングルクォート必須。

デプロイ反映確認のトラブルシューティング手順：①GitHub Actionsが成功しているか確認 → ②rolloutStateがCOMPLETEDか確認 → ③`aws logs tail`で新タスクが正常起動しているか確認 → ④COMPLETED確認後にCloudFront無効化を実行 → ⑤`get-invalidation`でStatus Completedを確認 → ⑥シークレットモードで確認。

### Auroraパスワードローテーション対応（恒久対応完了）
7日ごとに自動ローテーション発生。EventBridgeスケジュール（daily-ecs-restart）が毎朝JST 05:00に強制再デプロイ。加えて`src/lib/prisma`のProxyラッパーがP1000エラーを検知すると自動でSecrets Managerから最新パスワードを取得しPrismaClientを再構築、該当リクエストを1回だけ自動再試行する。
【2026-12-07】本番のタスク定義は、コミットSHAのイメージに固定されているので、毎朝05:00の再デプロイは、同じバージョンを再起動する（未確認の変更が入らない）。EventBridge（daily-ecs-restart）の指す先は、確認していない。ステージングには、毎朝の再起動がない（DBの7日ごとのパスワード更新は、src/lib/prisma の再接続で対応する前提。未確認）。
旧 deploy.yml（手動実行のみに変更済み）は、latest のイメージをビルドして、サービスを再デプロイするが、本番のタスク定義はSHA固定のため、実行しても反映されない。使わない（削除してよいかは、④に記載）。

### Bedrock関連リソース
- ECSタスクロール`ecsTaskRole-myapp`に以下2つのインラインポリシーを追加済み
  - `BedrockInvokeModelPolicy`／`BedrockMarketplaceSubscribePolicy`
- Anthropicモデルの「Submit use case details」フォームは提出済み
- ステージング用ロール ecsTaskRole-myapp-staging にも、同じBedrock2ポリシーとTextractAccessをコピー済み。

