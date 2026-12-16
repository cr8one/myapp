# Japan Sleeve System

社内業務システム。FileMakerの各システムの移行先として、機能を順次作っている。
本番：https://japansleevesystem.com ／ ステージング：https://staging.japansleevesystem.com
リポジトリ：cr8one/myapp（非公開）。作業環境：GitHub Codespaces（.devcontainer。Node 24＋PostgreSQL 17）

## 技術構成
- Next.js 16（App Router）／ TypeScript ／ Prisma（出力先 src/generated/prisma。git管理外）／ PostgreSQL（Aurora）
- AWS：ECS（Fargate）＋ ALB ＋ CloudFront、S3、Bedrock（OCR）、メールは nodemailer（SMTP）
- PDF：@react-pdf/renderer ／ Excel：xlsx（SheetJS）。共通処理は src/lib/xlsx-io.ts
- 主なサービス：抜き型/図面（DLMS）、CAD依頼書・DXF変換依頼書、トレイ使用予定、電子申請（得意先・稟議書・経理精算・PC持ち出し）、証憑管理、見積書、BPMS（dev_ テーブル）、端末管理
- 環境のリソース名は docs/INFRA.md。パスワード・トークンは、どのファイルにも書かない

## ドキュメントの使い分け
- docs/STATUS.md：残タスクと将来対応。着手前に、該当項目を読む。完了したら消す
- docs/FEATURES.md：完了済み機能の履歴。仕様や経緯を調べるときに grep で引く（毎回は読まない）
- docs/TECH-NOTES.md：規約の詳細と事故の記録。DB・承認フロー・PDF・メール・インポートに触るときに読む
- docs/INFRA.md：AWSのリソース名
- docs/archive/：引き継ぎドキュメントの原本（2026-12-07）。調べもの用
- 作業の区切りで、STATUS.md と FEATURES.md を更新する。開発記録の書き方は「実施日／カテゴリ（リリース・機能追加・バグ修正・メンテナンス・その他）／タイトル／内容」

## 開発の流れ
- 確認は `npm run build`（型検査）まで。`npm run dev` で画面を起動して確認する手順は望まれていない
- ローカルDB（japan_sleeve_db）は本番と同期していない。本番データは、ブラウザで本番画面を開いて確認する
- main へ直接 push できない（GitHub ruleset）。作業は `work/＜内容＞` ブランチで行う
- 型検査（`npx tsc --noEmit`）だけが .next/dev/types/validator.ts のエラーで失敗したら、`rm -rf .next/dev`
- 作業は GitHub Codespaces で行う。Codespaces には、AWSのキーを入れていない（`aws` コマンドは使えない）。AWSの確認・操作は、キーのある手元のMacで、ユーザーが行う
- Codespaces は、作り直したあとの最初のビルドで、`Can't resolve '@/generated/prisma'` で失敗することがある。`npx prisma generate` を単独で実行してから、もう一度ビルドする
- 使い終わったら、Codespaces を停止する（無料枠は、月120コア時間）。ユーザーに伝える。起動したままにしない
- 同じフォルダを、複数のClaudeアカウントが使うことがある。`git status` に、自分の作業と関係ない変更があっても、取り上げず、触らない。`git add` は、ファイルを指定する。ユーザーが「丸ごとデプロイしてよい」と言ったときだけ `git add -A`
- 既存ファイルを編集したら、コミットの前に `git diff` で、意図しない削除行がないか確認する
- シェルの注意（zsh・bash 共通）：`[id]` を含むパスは、シングルクォートで囲む。`grep --include='*.tsx'` も、クォートする

## デプロイ（2026-12-06〜の新方式）
1. work ブランチでコミット
2. `git switch staging && git merge work/＜内容＞ && git push origin staging`（ステージングに自動デプロイ）
3. staging.japansleevesystem.com で確認
4. GitHub Actions「Promote to Production」を実行（image_tag は空欄）。本番へ出る
5. 本番に出したあと、staging を PR で main に取り込む（2026-12-16に実施）。GitHub で compare/main...staging を開き、Able to merge と Files changed を確認して、「Create a merge commit」でマージする（squash・rebase は使わない。staging に取り込みのコミットが多く、履歴がずれて次回に余計な衝突が出るため）。取り込み後、main が staging より先に進むことがある（ワークフロー・docs の変更）。中身の変わらないデプロイを走らせないよう、staging へ戻すのは次の作業のときでよい
- イメージのタグはコミットSHA。latest は使わない
- マイグレーションは、サービスの入れ替えの前に、専用タスク（MIGRATE_ONLY=1）で1回だけ走る。失敗すると、本番は前のバージョンのまま動く
- 細かい変更のたびにデプロイしない。ある程度まとめる。所要は8〜10分ほど（2026-12-06のヘルスチェック短縮後は未測定）
- 反映の確認：ECSの PRIMARY が rolloutState=COMPLETED で、createdAt がコミットより後で、イメージのタグが今回のSHAであること。ロールバックされると、前のバージョンが COMPLETED で残るので、COMPLETED だけでは判断しない。毎朝05:00(JST)に、同じバージョンの自動再デプロイがある（createdAt で区別する）
- CloudFront の無効化は、画面が変わらないときだけ、ロールアウト完了後に1回
- 本番に出す前に、画面の確認を頼むときは、そのコードがデプロイ済みかを、先に確かめる

## DB・Prisma
- スキーマ変更：`npx prisma migrate dev --name xxx`のあと、**単独で** `npx prisma generate`
- 本番のマイグレーションは、マイグレーションファイルだけで適用する。debug-migrate との二重適用は禁止（2026-10-08に P3009 でロールバックした）
- 既存の列を消すときは、2回に分けてデプロイする（①スキーマで `@ignore`→デプロイ→完了確認 ②列を消すマイグレーション→デプロイ）
- **`$transaction` は、必ずコールバック形式** `$transaction(async (tx) => {...})`。`src/lib/prisma` のProxyラッパーの都合で、配列形式は壊れる（2回再発）
- 子データを「全部消して作り直す」更新：①画面から返った id・親ID・createdAt をそのまま create に渡さない ②削除と作成は1つの $transaction ③子の配列が送られたときだけ入れ替える
- 日本語の並び順は、生SQL＋`COLLATE "und-x-icu"`。生SQL（`$queryRawUnsafe`）はビルドで検査されないので、`npx prisma db execute --stdin` で、先にローカルで試す。列名は schema.prisma の `@map` を見て決める
- 文字列の連番（uid など）の最大値は、数値にキャストして取る（`MAX(CAST(uid AS INTEGER))`）
- `t_m_approval_routes` と `t_user_approver_settings` は、必ず `service_type` で絞る
- 新しいテーブル：項目名は snake_case、`@map` なし。`src/lib/db-management/schema-groups.ts` の `DB_SERVICE_GROUPS` に追記する。SQLでは、`@@map` の実テーブル名を使う
- 既存テーブルに項目を足すときは、①スキーマ＋マイグレーション ②API ③画面 ④（Excel入出力があれば）4ファイルを、セットで直す
- 変更履歴は `createAuditLog()`。`service` を必ず渡す。diff は `{ before, after }`。BPMSは `lib/dev-history.ts` の部品を使う
- 日付（`@db.Date`）：保存は `new Date("yyyy-mm-dd" + "T00:00:00.000Z")`、取り出しは `toISOString().slice(0, 10)`

## 実装の規約
- 画面の文言とやり取りは、すべて日本語
- 選択欄は、ネイティブの `<select>`（shadcn の Select は使わない）。全フォーム入力に `autoComplete="off"`
- 共通部品（src/components/ui/）を、先に検討する。ユーザーを選ばせる画面は `searchable-select-modal.tsx` の部品を使う。日付入力は `input.tsx`
- 一覧は table-fixed。一覧の取得中は、`fetching`（初期値 true）で、「読み込み中」を出す
- 携帯対応は、必ず `md:` 付きで書く（PCの見た目を変えない）
- `"use client"` のファイルの関数は、サーバー側から import できない。両方で使うものは `src/lib/` に置く
- `/api` は middleware の対象外。書き込み系のAPIは、各APIが権限を確認する（`requireAdmin()` など。src/lib/permissions.ts）
- メールを送る操作は、確認ダイアログ（送信して実行／送信せず実行／キャンセル）を必ず挟む。APIは `send_mail === true` のときだけ送る。ステージングは、メールを送れない
- S3クライアントは、`requestChecksumCalculation` と `responseChecksumValidation` を `"WHEN_REQUIRED"` にする
- 大量データのアップロードは、S3の署名付きURL経由で、`{ key, offset }` を繰り返し送る（WAFと60秒のタイムアウト対策）
- CSVなどの `Content-Disposition` の filename は、ASCIIのみ
- 外部のフォント・ライブラリは、ライセンスを確かめる。印影には、SIL OFL のフォントか、実物の画像を使う
- PRINSER連携：`tray_cd`（内部コード）と `rendo_tray_cd`（現場の実務コード）を取り違えない。要件のときに確かめる
- 新しい紙帳票の電子化、承認フロー、PDF（react-pdf）、xlsx入出力は、docs/TECH-NOTES.md の標準パターンに従う

## 作業のしかた（これまでの指摘から）
- 頼まれた範囲を、勝手に広げない。仕様変更の指示は、範囲を自分の言葉で言い直してから、設計に入る
- 既存の画面・パス・テーブルの構成、ドメイン知識を、推測で決めない。grep や実際のコードで確かめる。別の画面と同じ作りだろうと決めつけない
- 運用や権限の前提は、ユーザーに聞く前に、このファイルと docs、コードで調べる
- 「できない」と書くときは、画面に操作がないだけか、データとして不可能かを、区別する
- システムの外で決める運用事項（規程の文面など）を、システムの作業項目に挙げない
- ふだんは、実行前の確認を挟まずに進める。ただし、次は必ず先に確認する：デプロイ、本番のAWSやDBを変える操作、元に戻せない操作
- 画面に出ない保存エラーは、ブラウザの Network タブの Status と Response、または `aws logs tail /ecs/myapp-task --since 10m --region ap-northeast-1 --no-cli-pager` で調べる
- 本番の調査のために、一時的なAPIルート（/api/debug-*）を作ったら、調査のあとで必ず削除する

## AWS
- `aws` には、常に `--no-cli-pager` を付ける。Secret ID の `!` は、シングルクォートで囲む（Codespaces では実行できない。上記のとおり、ユーザーが手元のMacで実行する）
- 本番を変える `aws` コマンドと、本番DBへの直接操作は、実行前に確認する
- タスク定義のJSON（SMTPのパスワードなどを含む）は、作業後に削除する
- GitHubのトークンを、リモートURLに埋め込む運用は、やめる方向（docs/STATUS.md の「セキュリティ検討」）。トークンを、ファイル・チャットに出さない
