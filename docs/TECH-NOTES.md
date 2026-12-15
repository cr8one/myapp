# 技術規約の詳細・事故の記録（元：①の後半）
> 引き継ぎドキュメント（2026-12-07更新）から、内容を変えずに切り出したもの。未整理のため、古い記述や、チャット運用が前提の記述が残っている。Claude Codeで作業しながら、不要な部分を削っていく。
> チャットでコマンドを貼り付けて作業する運用の規則（元の①前半）は、Claude Codeでは不要なので、入れていない（原本は archive に残る）。「デプロイ」節には、ユーザーにコマンドを実行してもらう前提の記述が残っている。

### 共通UIコンポーネント（src/components/ui/配下）の改修について
- `src/components/ui/input.tsx`のような全画面共通で使われるコンポーネントを修正すると、その1ファイルの変更だけでアプリ全体の該当箇所に一括で反映される。個別ページを1つずつ直すより効率的なため、「共通コンポーネントで解決できないか」を先に検討するとよい。
- 日付入力欄（type="date"）はブラウザのネイティブ実装上、年・月・日が別々の区画（セグメント）に分かれるため、フルの日付文字列をそのままコピペで一括貼り付けすることができない仕様上の制約がある。対応として、input.tsxでは表示上はtype="text"のペースト可能な入力欄とし、blur/paste時にYYYY-MM-DD等の入力パターンを自動でYYYY-MM-DDに正規化する。カレンダーによる選択は右端に配置したアイコンボタンから隠しtype="date"のshowPicker()を呼び出す方式とし、フィールド本体のクリックではピッカーを開かない。この方式を標準パターンとする。
- 【2026-11-04】上の日付入力欄（DateInput）の外側の枠は、`<div className="relative w-full">` で、親の幅いっぱいに広がる。渡した className は、中の入力欄だけに届き、外側の枠には届かない。そのため、`<Input type="date" className="w-44">` のように渡すと、入力欄だけが細くなり、カレンダーのアイコンが、枠の右端に取り残される（経理精算の出張期間で発生）。日付欄を狭くしたいときは、部品は変えず、呼び出す側で、幅を決めた箱（例：`<div className="w-40">`）で包む。時刻など他の入力欄と1行に並べる場合は、flex の中で、日付の箱に shrink-0 を付ける。
- **オートフィル対策の標準パターン**：新規登録フォームのメール・パスワード欄がブラウザに自動入力されてしまう場合、`autoComplete="off"`だけでは効かないことがある（Chrome系ブラウザの既知の挙動）。`name`属性に非標準の値（例：`new_user_email_addr`）を付与し、パスワード欄は`autoComplete="new-password"`にすることで抑制できる。
- 必須項目の印：src/components/ui/required-mark.tsx（RequiredMark / RequiredLegend）。赤い「*」（kind="save"）は保存に必須（依頼日・依頼営業名）、オレンジの「※」（kind="request"）は依頼するときに必須（タイトル・依頼内容・用紙・仕上個数・希望納期）。CAD依頼書の新規作成画面と、詳細画面の編集モードで使用。依頼時の必須項目を変えるときは、詳細画面の handleOpenRequestMail、request-mail/route.ts、印の3か所を揃える。

### 外部ライブラリ・フォントのライセンス確認
- バーコードフォント（CODE39.ttf等）のように、名前が汎用的で出所不明なフォントファイルを組み込む場合、ライセンスが不明・商用利用不可の可能性があるため、そのまま採用しない。可能な限り、MITライセンス等の商用利用が明確に許可されたnpmライブラリ（例：JsBarcode、SVG描画でフォントファイル不要）に切り替えることを提案する。
- 印章・デジタル印影用途は特に制限が厳しいフォントライセンスが多い（上記「技術規約」参照）。この用途でフォントを使う場合は、SIL OFL等ソフトウェア組み込み前提のライセンスを選ぶこと。

### 成果物の出力形式
- 開発記録・まとめ・要約・議事録等を依頼された場合、特別な指示がない限り常にチャット上のテキストで出力する。フォーマットは「実施日／カテゴリ（リリース・機能追加・バグ修正・メンテナンス・その他）／タイトル／内容」の4項目を1件ずつ独立させて記載する。Word文書(docx)やExcel・PDF等のファイル形式での出力は、ユーザーが「Wordで」「ファイルで」「ドキュメントとして」等と明示的に指示した場合のみ行う。
- 引き継ぎドキュメントへの追記・修正の指示（行番号つき、編集はユーザーが行う）を頼まれた場合は、次の形で出す。①添付ドキュメントを全文読んでから書く。②番号つきの1本の手順にして、各手順に「検索する文字列（既存の行の、一意な部分）」と、変更前・変更後の内容を併記する。行番号は目安として添える（編集でずれるため、検索を優先する）。③挿入・置換する文は、そのまま貼れるコードブロックにする（「」や説明を混ぜない）。④行の途中への追記は避け、「この行の直後に追加」か「この行を次の1行に置き換える」にする。⑤見出しの日付、解消済みの残タスク、回数の記載、既存の記載との食い違いも突き合わせて、手順に含める。⑥検索する文字列が、全体で1件だけ一致することを、出す前に確かめる。⑦推測で書いた箇所は、冒頭にまとめて断る。

### Prisma運用
- Client出力：`src/generated/prisma`
- Next.js 16：paramsは`Promise<{ id: string }>`型でawait必須
- スキーマ変更後はローカルで`npx prisma migrate dev --name xxx`実行 → 必ず単独で`npx prisma generate`も実行（自動反映されず型エラーになるケースが複数回発生）。
- スキーマ変更後は各Macで`npx prisma generate`必要（生成ファイルはgit管理外）。スキーマにフィールドを追加したのにビルドや実行時に「Unknown argument」「Property does not exist on type PrismaClient」エラーが出た場合、まず`npx prisma generate`が最新スキーマから再実行されているか確認する。
- `npx prisma migrate dev --create-only` は、新しいマイグレーションのファイルを作るだけで適用しないが、ローカルDBに未適用の既存マイグレーションがあれば、それらは適用される（2026-10-13、git pull で取り込んだ4本が適用された）。ローカルDBへの影響を避けたい場合は、先に `npx prisma migrate status` で、未適用の有無を確認する。
- Prisma接続の自動再接続機能：`src/lib/prisma`はProxyでラップした軽量ラッパーをexportしており、P1000（認証エラー、Auroraパスワードローテーション由来）を検知すると自動でSecrets Managerから最新の認証情報を取得し再接続する。既存コードの`import { prisma } from "@/lib/prisma"`の書き方は変更不要。
- src/lib/prismaのProxyラッパーは、各メソッド呼び出しを即座にawaitして実行してしまう作りのため、prisma.$transaction([配列])という配列形式で複数の操作を渡すと、配列に渡る前に各操作が個別に実行済みになってしまい、Prisma本体がAll elements of the array need to be Prisma Client promisesという検証エラーを投げる（しかも配列内の処理自体は実行済みなので、エラー表示後に処理は完了しているという紛らわしい挙動になる）。このラッパー環境下では$transactionは必ずコールバック形式（$transaction(async (tx) => { ... })）で書くこと。既存コードに配列形式の$transactionが残っていないか、今後の実装時にも注意する。2026-10-04に、トレイ使用予定の締め作業APIで、配列形式の $transaction を書いて再発した。本番で「All elements of the array...」が出た。コールバック形式（async (tx) =>）に直した。新しいAPIで複数の書き込みをまとめるときは、この項を先に確認すること。
- 2026-11-09に、ユーザー管理の「持ち出し用端末」の保存API（api/users/[id]/takeout-devices/route.ts の PUT）で、また配列形式の $transaction を書いて再発した。本番で「保存に失敗しました」としか出ず、サーバーのログも空で、原因の特定に手間取った（行177の追記を参照）。コールバック形式に直した。新しいAPIで複数の書き込みを書く前に、この項を必ず確認すること。
- 【2026-11-30】「子のデータを全部消して、作り直す」更新API（BPMSの会社の PUT）の注意。①画面が送り返す既存の行には、id・親のID（companyId）・createdAt・updatedAt が入っている。それをそのまま create に渡すと、Unknown argument `companyId` で失敗する（担当者がいる会社だけ失敗するので、保存できる日とできない日があるように見える）。必要な項目だけを取り出して渡す（id と createdAt は、引き継ぎたいなら渡す。親のIDは、親の更新の中の create なので、渡さない）。②削除と更新は、必ず、1つの $transaction（コールバック形式。上の項）にまとめる。別々に実行すると、更新が失敗したときに、削除だけが残って、データが消える（2026-11-29〜30、会社の担当者が消えた）。③子の配列は、送られてきたときだけ入れ替える（送られなければ、今のまま）。
- **【重要】service_typeによるデータ分離について**：`t_m_approval_routes`（共通承認ルート）および`t_user_approver_settings`（ユーザーごとの可変承認者設定）は、2026-08-19以降、複数のサービス（得意先申請=`tokui_credit`、稟議書=`ringi`）で共有するテーブル構造になっている。このテーブルをクエリする際は必ず`service_type`で絞り込むこと。絞り込みを忘れると別サービスの承認者設定が混入するバグになる（2026-08-20に得意先申請側で実際に発生・修正済み）。新しいサービスの承認フローを追加する際は、既存の得意先申請・稟議書双方のクエリ箇所に影響がないか必ず確認する。
  tokui_credit（得意先申請）、ringi（稟議書）。
  tray_usage_plan：t_user_approver_settings のみ。トレイ使用予定の承認者。特定のユーザーを指定した設定だけが、承認の対象。
  tray_irregular_order：イレギュラートレイ発注書。申請者側は t_user_approver_settings、購買側は t_m_approval_routes（トレイ承認経路マスタ）で管理。
  voucher：t_user_approver_settings のみ。証憑管理の精査（step_order 1）・検印（step_order 2）。役職（position_id）は使わず、全社共通の承認ルート（t_m_approval_routes）にも入れない。
  accounting：t_user_approver_settings のみ。経理精算の、起案者側の承認者（役職つき、人数は可変）。ユーザーマスタの承認者設定の「経理精算」ボタンで設定する。各ステップに、「必要になる金額」（t_user_approver_settings.min_amount。0は、金額に関係なく必要。2026-11-28追加。使うのは、御得意先接待承認書だけ）がある（入力欄は、経理精算のタブだけに出る）。
  accounting_trip_expense：t_m_approval_routes のみ。経理精算（出張旅費精算書）の、経理側の共通承認者（経理担当・経理マネージャー・専務・社長など）。書類の種類ごとに、service_type を分ける（accounting_＜種類＞）。電子申請マスタの「経理精算共通承認者設定」タブで管理する。
  pc_takeout：t_user_approver_settings と t_m_approval_routes の両方。PC持ち出し申請の、確認者（t_user_approver_settings。起案者ごと。役職つき、人数は可変、空ならその段は飛ぶ。ユーザーマスタの承認者設定の「PC持ち出し」ボタンで設定する）と、ISMS責任者（t_m_approval_routes。全社共通。役職は選ばず、名前を手入力して category 列に保存する。電子申請マスタの「PC持ち出し共通承認者設定」タブで管理する）。
- **【2026-09-16追加】AuditLog（audit_logs）運用ルール**：`createAuditLog()`呼び出し時は`service`（`src/lib/db-management/schema-groups.ts`のDB_SERVICE_GROUPSで定義した`dlms`/`cad`/`eapp`等のキー）を必ず渡すこと。UPDATE時の`diff`は`{ before: {...}, after: {...} }`形式で渡す（テーブル定義側に強制力は無く、呼び出し側の運用ルールのみで担保されている点に注意）。
  - CAD依頼書向けに履歴機能を実装した際、diffにclassification（表示用の分類文字列。例：「新規」「編集」「依頼」「着手」「完了」「保留」「依頼キャンセル」「複製」「添付追加」「添付削除」）とchangedFields（{field, label, before, after}の配列）を独自に含める形にした、という実装パターンを追記推奨。action（CREATE/UPDATE/DELETE）は変えず、UI表示用の分類はdiff内で自由に持たせる方式。参考実装：src/lib/cad/request-history.ts、src/app/api/cad/requests/route.ts等、「作業時間」（作業標準時間・ミシン罫・前準備・追加パーツ数の変更。targetModelは CadRequest のままで、CAD依頼書の履歴に出る）DXF変換依頼書向けはsrc/lib/cad/dxf-request-history.tsを新設し同一パターンで実装（2026-09-24）。
  - 【2026-11-07追加】BPMS（service="dev"）の履歴は、CAD依頼書と同じ diff の形（classification と changedFields）で、汎用の部品を使う。項目名の対応表（DBの項目名→画面のラベル）を、モデルごとに lib/dev-history.ts に持ち、前後の比較は lib/history-diff.ts の diffFields、記録は logDevCreate／logDevUpdate／logDevDelete（変更がないときは記録しない）。別のサービスに履歴を足すときも、この2つの部品を使う（src/lib/cad/request-history.ts は CAD専用なので、流用しない）。画面は components/audit-history.tsx（targetModel と targetId を渡す）。履歴を読めるモデルは、api/audit-history/route.ts の ALLOWED_MODELS に限る。
- **【2026-09-16追加】DB管理機能（`/dashboard/system/db-management`）のテーブル許可リストについて**：新しいPrismaモデル（テーブル）を追加した際は、`src/lib/db-management/schema-groups.ts`の`DB_SERVICE_GROUPS`にも忘れず追記すること。ここに載っていないテーブルはDB管理画面からのSQL操作対象外（allowlist方式）になるため、追記漏れがあると新テーブルがDB管理画面に表示されない。2026-10-04時点で、t_tray_usage_settings は追記済み。t_tray_irregular_orders と t_tray_irregular_order_steps は2026-10-06に追記済み。t_cad_work_times、m_cad_standard_times、t_cad_schedule_placements、m_cad_work_rules、t_cad_work_day_overrides は2026-10-10〜12に追記済み。
- 証憑管理の11テーブル（DB管理グループの key は voucher）は、2026-10-27〜29に追記済み：t_vouchers、t_voucher_approval_steps、t_voucher_files、t_voucher_histories、t_voucher_correction_requests、m_voucher_options、m_voucher_partners、m_voucher_serials、m_voucher_managers、t_voucher_regulations、t_voucher_regulation_files。
- 経理精算の5テーブル（DB管理グループの key は eapp）は、2026-10-31〜11-01に追記済み：t_acct_slips、t_acct_slip_approval_steps、t_acct_slip_files、t_acct_trip_expenses、t_acct_slip_histories。規定等の2テーブル（t_eapp_regulations、t_eapp_regulation_versions）と、出張区域マスタ（t_eapp_trip_areas）は、2026-11-03に追記済み。
- 見積書の10テーブル（DB管理グループの key は estimate）は、2026-11-10〜11-18に追記済み：m_est_standards、m_est_sheet_defs、m_est_sheet_items、m_est_standard_sheets、m_est_standard_values、m_est_standard_tiers、m_est_standard_cells、t_estimates、t_estimate_lines、m_est_categories。
- PC持ち出し申請の4テーブル（DB管理グループの key は eapp）は、2026-11-08に追記済み：t_pc_takeout_requests、t_pc_takeout_approval_steps、t_pc_takeout_histories、t_user_takeout_devices。
- **"use client"を付けたファイルに定義した関数は、たとえ純粋関数（DOM操作もReact hooksも使わない）であっても、API route（サーバー側）から直接importして呼び出すとAttempted to call X() from the server but X is on the clientという実行時エラーになる。サーバー・クライアント両方から使う可能性があるヘルパー関数（例：区分値からソートキーやラベル文字列を計算する関数など）は、"use client"を付けないsrc/lib/配下のファイルに定義し、UIコンポーネント側の"use client"ファイルはそこから再エクスポートする形にする。
- **文字列型（String）の連番フィールド（uid等）に対してfindFirst({ orderBy: { uid: "desc" } })でMAX+1方式の採番を行っている箇所は要注意。旧システム由来などで桁数の異なる値（例：1桁の"9"）が混在していると、文字列の辞書順比較では"9" > "10001"と誤判定され、実際の最大値より小さい番号が採番されて一意制約違反になる（CAD依頼書uidで発生・修正済み：2026-09-18）。対処法は、$queryRawでMAX(CAST(uid AS INTEGER))のように数値キャストしてMAXを取得する方式に変更すること。同様の文字列連番採番ロジックが他のテーブルにもないか、気づいた際に点検する。（2026-09-24）でDXF変換依頼書の新規importルートを実装した際、最初から数値キャスト方式（$queryRawでMAX(CAST(uid AS INTEGER))）を採用し同じ不具合を回避した。一方、CAD依頼書のimport routeも、2026-10-01に数値キャスト方式へ修正済み。
- 【2026-10-27】証憑のファイルNoは、Int（画面では6桁）で、m_voucher_serials（1行だけ）の next_value を、$transaction のコールバック内で increment して採番する。increment 後の値から1を引いた値が、割り当てるNo。2人が同時に登録しても重複せず、登録に失敗すれば番号も戻る。訂正・削除依頼の request_no は、最大値+1（Int）で、同時申請は一意制約で片方が失敗する。
- 【2026-11-12〜11-24追加】Prisma運用の追記（見積書で得た知見）：①`$transaction(async tx => ...)` の対話型は、標準のタイムアウトが5秒。件数が多い書き込み（基準の取り込みなど）は、`{ maxWait: 10000, timeout: 120000 }` を指定する。②複合の一意制約（`@@unique([a, b])`）の `where` は、`a_b: { a, b }` の名前になる（例：`standard_id_sheet_def_id`）。③Json列に入れる値は、`JSON.parse(JSON.stringify(x))` を通す（型が合わないため。`toJson()` を `src/lib/estimate/save.ts` に置いた）。④`@db.Date` の日付は、`new Date("yyyy-mm-dd" + "T00:00:00.000Z")`（UTCの0時）で入れ、取り出すときは `toISOString().slice(0, 10)`。⑤Decimal列には、数値をそのまま渡せる。取り出した値は `Number()` に通す。⑥`createMany` に `skipDuplicates: true` を付けると、一意制約の重複を飛ばせる。

### 本番DBマイグレーション手順
- ローカル：`npx prisma migrate dev --name xxx`実行 → 必ず単独で`npx prisma generate`も実行。
- `src/app/api/debug-migrate/route.ts`にCREATE TABLE IF NOT EXISTS等のSQLを作成→デプロイ後ブラウザで`https://japansleevesystem.com/api/debug-migrate`を開く→`{"ok":true}`確認後、debug-migrateを削除して再デプロイ。この手順を毎回徹底する（2026-08スレッドでは2回実施：categoryカラム追加、planned_related_stepsカラム追加）。
- 既存テーブルへの項目追加を含むデプロイ（例：user_permissions、t_tray_usage_plans）、User（ログインで読まれる）は、デプロイ完了から debug-migrate の実行までの間、そのテーブルを読む画面が一時的にエラーになる。完了を確認したら、すぐに実行する。user_permissions は、ほぼ全画面の権限判定で読むので、特に注意する。
- 【2026-10-25〜29】user_permissions（voucher_view・voucher_edit）と User（main_base_id）への列追加は、debug-migrate を使わず、マイグレーションファイルだけで本番に適用した。デプロイ後の画面確認で、ログイン後の画面にエラーは出なかった（切り替えの最中の画面は未確認）。上の注意が、今も必要かどうかは、未確定。
- SQLは、IF NOT EXISTS で何度実行しても安全にする。外部キーは、pg_constraint を確認する DO ブロックで追加する。
- 【2026-10-08 事故】debug-migrate で先に列を追加し、同じ列を追加するマイグレーションファイルもデプロイしたため、起動時の prisma migrate deploy が失敗して P3009 になった。新タスクが起動せず、ECSが前バージョンにロールバックした。原因は推定（最初の失敗のエラー本文は確認できていない）。
同じ変更を、debug-migrate とマイグレーションファイルの両方で、本番に適用しない。
復旧手順：entrypoint.sh の prisma migrate deploy の直前に npx prisma migrate resolve --applied <migration_name> || true を一時的に足してデプロイ→起動を確認したら削除して再デプロイ。【2026-12-07】2026-12-06から、マイグレーションは、デプロイの前に専用タスクで走る。失敗すると、本番のサービスは入れ替わらず、前のバージョンのまま動き続ける。この復旧手順（entrypoint.sh に resolve を足す）が、新方式でも使えるかは、未検証。
- マイグレーションの適用確認は、aws logs tail /ecs/myapp-task --since 3h --region ap-northeast-1 --no-cli-pager | grep -i -E "migrat|<マイグレーション名>|P30" で行う。--since 20m だと、新タスクの起動ログが範囲外になり、何も出ないことがある（2026-10-11に発生。範囲を広げると出た）。新方式では、専用タスクの記録も、同じログ（本番は /ecs/myapp-task）に出る。MIGRATE_ONLY=1: exiting after migration. の行が目印（ステージングで確認済み。本番は未確認）。
- push の直後は、新タスクがまだ起動しておらず、ログが空になる（2026-10-28に発生）。describe-services で、PRIMARY の rolloutState が COMPLETED になってから実行する。
- マイグレーションだけでなく、本番の実データを調査したい場合（例：採番の不整合調査）も同様のパターンが使える：一時的な調査用APIルート（例：/api/debug-xxx-check）を作成→デプロイ→ブラウザで直接叩いて結果のJSONを確認→調査が済んだらルートを削除して再デプロイ、という手順。ローカルDBは本番と同期していないため使えない。
- テーブル名はPrismaモデル名ではなく`@@map`で指定した実テーブル名を使うこと。
- 新しいテーブルの項目名は snake_case で、@map は付けない（トレイ管理、証憑管理が同じ流儀）。User や UserPermission のような古いテーブルは camelCase で、@map を付けている。
- 【2026-11-28】BPMSの dev_ テーブルは、camelCase の列と、@map で snake_case にした列が混ざっている（dev_companies の createdAt は @map なし、dev_company_contacts の createdAt は @map("created_at") あり）。新しい dev_target_year_masters と dev_company_target_years は、dev_company_contacts と同じ流儀（camelCase＋@map）にした（上の snake_case の規約の例外）。次にBPMSのテーブルを足すときも、どちらにするかを、先に決める。
- 【2026-10-13】新しいテーブルの作成と同時に初期データを入れたい場合は、`npx prisma migrate dev --create-only --name xxx` でファイルだけ作り、生成された migration.sql の末尾に INSERT を追記してから、`npx prisma migrate dev` で適用する。再実行しても安全なように `ON CONFLICT (主キー) DO NOTHING` を付ける。Prismaが生成する CREATE TABLE では、`@updatedAt` の列にDB側の初期値がないため、INSERT で updated_at に `CURRENT_TIMESTAMP` を明示する（例：m_mobile_service_settings の bpms 行）。debug-migrate は使わず、起動時の prisma migrate deploy で本番に適用された。
- 【2026-10-18】announcements.expiresAt の追加で、debug-migrate とマイグレーションファイル（20261018133445_add_announcement_expires_at）の両方を使った（行92〜93の禁止事項に反する）。P3009 などの問題は出なかった。起動時の prisma migrate deploy が先に列を追加し、後で開いた debug-migrate は IF NOT EXISTS のため何も変えなかったためと推定する。マイグレーションファイルだけでも足りた可能性が高い（debug-migrate なしの場合は試していないので推定）。列の追加は、まずマイグレーションファイルだけでデプロイし、起動ログ（行95のコマンド）で適用を確認する。
- 【2026-10-25〜29】証憑管理のマイグレーション5本は、すべて、マイグレーションファイルだけで本番に適用した（debug-migrate は不使用。起動ログで適用を確認済み）：20261025081346_add_voucher_permission、20261027040816_add_user_main_base、20261027044623_add_voucher_tables（採番の最初の1行を INSERT で投入。--create-only の手順）、20261028074603_add_voucher_managers、20261028090154_add_voucher_regulations。
- 【2026-10-31〜11-04】経理精算まわりのマイグレーション6本も、すべて、マイグレーションファイルだけで本番に適用した（debug-migrate は不使用）。一覧は、④の行461の後ろの追記を参照。
- 【2026-11-03】既存の列を消すときは、2回に分けてデプロイする。マイグレーションは、新方式では、サービスの入れ替えの前に、専用タスクで走る。そのあと、入れ替えが終わるまで、古いコードのタスクが、新しいスキーマで動く時間が残る。古いコードが、消す列を読んでいると（user_permissions なら、ほぼ全画面）、その間、エラーになる。手順：①スキーマの列に @ignore を付けて、Prismaクライアントから外す（データベースは変わらない）→デプロイ→ロールアウトの完了を確認（PRIMARY だけが残る）②スキーマから列を消して、マイグレーションを作る→デプロイ。travel_view と travel_edit は、この手順で消した（①コミット 5f10542、②コミット 5009a99）。
- 【2026-11-08〜11】PC持ち出し申請のマイグレーション4本も、debug-migrate は使わず、マイグレーションファイルだけで本番に適用した（一覧は、④の行490の後ろの追記を参照）。列の削除（付属品・必要ソフト）は、上の2回に分ける手順で行った（①スキーマの2列に @ignore を付けてデプロイ→画面から欄が消えたことを確認②スキーマから2列を消して、マイグレーション drop_pc_takeout_accessories_software を作ってデプロイ）。連番（autoincrement）の開始番号を変えるときは、npx prisma migrate dev --create-only で空のマイグレーションを作り、SQL を手で書く（SELECT setval(pg_get_serial_sequence('テーブル名', '列名'), GREATEST(基準値, COALESCE((SELECT MAX(列) FROM テーブル), 0)), true);。すでに大きい番号があっても、小さい番号に戻らない）。Prismaのスキーマに書けない制約（条件つきの一意インデックスなど）も、--create-only で作ったファイルの末尾に、手で足してから、npx prisma migrate dev で適用する（t_user_takeout_devices_one_main_per_user）。
- 【2026-11-16】BPMS種別マスタの表示順（sort_order）も、2回に分けて消した（①スキーマの列に @ignore を付けて、furigana 列の追加と一緒にデプロイ→起動ログで適用を確認②スキーマから列を消して、マイグレーション 20261116044352_drop_dev_company_type_sort_order を作ってデプロイ。コミット 5b0422f）。消す前に、その列を読むコードがないかを、`grep -rn "dev_company_type_masters\|sort_order" src prisma/schema.prisma` で確かめた（ほかのテーブルの sort_order が大量に出るので、dev_company_type_masters に関係する行だけを見る）。

### デプロイ（実装後は必ずセットで出すこと）

デプロイ手順（2026-12-06〜の新方式。main への直接pushは禁止、main へ push しても本番は動かない）：
1. 作業用ブランチ（work/＜内容＞）で変更し、コミットする。
2. staging ブランチに取り込んで push する（ステージングに自動デプロイ。Actions「Deploy to Staging」）。
   git switch staging && git merge work/＜内容＞ && git push origin staging
3. https://staging.japansleevesystem.com で確認する。
4. GitHub の Actions →「Promote to Production」→ Run workflow（image_tag は空欄＝いまステージングで動いているイメージ）で本番に出す。
5. 本番に出したあと、staging の内容を、プルリクエストで main に取り込む（未整備。④を参照）。
- イメージのタグは、コミットSHA。latest は使わない（昇格は latest を拒否する）。
- マイグレーションは、サービスの入れ替えの前に、専用タスク（MIGRATE_ONLY=1）で1回だけ実行される。失敗すると、入れ替えは始まらない（Actionsの「Run DB migration」で失敗が見える）。
- 旧方式（〜2026-12-05）：mainへのpushだけで本番にデプロイされた。
- 【2026-11-24追加】同じMacで、ほかのアカウントも、同じシステムを、同時に修正している。`git status` に、指示していないファイル（ほかのアカウントの変更）が出ていても、間違いではない。ユーザーが「丸ごとデプロイしてよい」と言ったときは、`git add -A` でまとめてコミット・デプロイしてよい（コミットメッセージに、ほかのアカウントの分を含むことを書く。マイグレーションも一緒に適用される）。言われていないときは、ファイルを指定して `git add` し、`git diff --cached --stat` で、自分の変更だけであることを確認する。既存ファイルを編集したときは、コミットの前に `git diff ファイル` で、削除された行（`-`）が、意図したものだけかを確認する（2026-11-13に、置換で、取り込みのリンク3行が、意図せず消えたことがある）。【2026-12-07】コミットは作業用ブランチに出す。同じフォルダを、2つのClaudeアカウントで使うので、作業の区切りで、必ず、コミットしてpushしてから切り替える。会社Macでは、片方の作業中に、もう片方がブランチを切り替えない。
CloudFrontキャッシュ無効化（デプロイ後に404 ChunkLoadErrorが出た場合、または画面が変わらない場合）：
```
aws cloudfront create-invalidation --distribution-id E1CTGKHCRQDSYC --paths "/*" --no-cli-pager
```
- **【重要・2026-08確立】1回のデプロイは、push完了からロールアウトCOMPLETEDまで実測で概ね8〜10分かかる。** これは仕様上の通常所要時間（ヘルスチェック猶予60秒＋ALBヘルスチェック間隔×判定回数＋旧タスクのドレイン待ち＋API反映のタイムラグの合計）であり、異常ではない。デプロイのたびに「もう少し待ってください」を繰り返さず、実行直後に「8〜10分程度かかります」と一度伝え、待機中は他の作業を並行して進める。【2026-12-07】ヘルスチェックを短縮した（「デプロイ」節の、ヘルスチェックの項を参照）。短縮後の所要時間は、まだ測っていない。ステージングで、ECSが steady state になったあとも、rolloutState が IN_PROGRESS のまま、Actionsの完了が10分以上遅れたことがあった（最終的には COMPLETED。失敗ではなかった）。判断は、ECS側の rolloutState と、イメージのタグで行う。
- **【重要・2026-09-26追加】** さらに、「8〜10分程度かかります」と伝えるだけで終わらせず、その場で完了確認用のコマンドも一緒に提示する。
  定型パターン：
  「デプロイが開始されました。8〜10分程度で完了予定です。完了確認は同じコマンドで行えます。」
    aws ecs describe-services --cluster myapp-cluster --services prod-service-v2 --region ap-northeast-1 --no-cli-pager --query "services[0].deployments[].{id:id,status:status,taskDefinition:taskDefinition,rolloutState:rolloutState,createdAt:createdAt}"
   - update-service が返すIDは、完了確認に使えない。判断は、PRIMARY の rolloutState が COMPLETED、createdAt が今回のpushの時刻、イメージのタグが、想定のコミットSHAであること（タスク定義の番号は、昇格のたびに増える。2026-12-06時点で myapp-task:26）。確認：aws ecs describe-task-definition --task-definition $(aws ecs describe-services --cluster myapp-cluster --services prod-service-v2 --region ap-northeast-1 --no-cli-pager --query "services[0].taskDefinition" --output text) --region ap-northeast-1 --no-cli-pager --query "taskDefinition.containerDefinitions[0].image" --output textであることで行う。 
   - ロールバックされると、前バージョンが PRIMARY・COMPLETED に戻り、createdAt も古いままになる。COMPLETED だけで、新バージョンの反映と判断しない。次のコマンドで確認する（2026-10-08の実績）。
aws ecs describe-services --cluster myapp-cluster --services prod-service-v2 --region ap-northeast-1 --no-cli-pager --query "services[0].events[0:8].[createdAt,message]"
deployment failed: tasks failed to start と rolling back to deployment が出ていれば失敗。
  ユーザーがGitHub Actions画面を都度開く手間をなくし、コマンド実行→結果貼り付けのやり取りだけで完結させる。`rolloutState: COMPLETED`を確認できたら、その後の作業（本番動作確認、必要な場合のみCloudFront無効化）を案内する。
- **【重要・2026-08確立】細かい変更のたびに毎回デプロイせず、ある程度の変更をまとめてから1回でデプロイする。**
- CloudFrontキャッシュ無効化は、ECSの新タスクがロールアウト完了してから実行すること。デプロイ直後（ECSロールアウトがIN_PROGRESS中）に無効化すると、まだ古いコンテナが応答している状態でCloudFrontが再度その古い応答をキャッシュしてしまい、何度無効化しても新しい内容が反映されないという事象が発生した。
- **Invalidationは1回発行すれば十分**。何度も連打すると逆に完了が遅れる／分かりづらくなる。発行後は`aws cloudfront get-invalidation --distribution-id E1CTGKHCRQDSYC --id <ID> --region ap-northeast-1 --no-cli-pager --query "Invalidation.Status"`で同じIDのステータスをポーリングし、`Completed`を待つ。
- 正しい確認手順：①`aws ecs describe-services --cluster myapp-cluster --service prod-service-v2 --region ap-northeast-1 --no-cli-pager --query "services[0].deployments"`でrolloutStateがCOMPLETEDになるまで待つ→②COMPLETEDを確認してからCloudFront無効化を実行→③Invalidationのget-invalidationでCompletedを確認→④シークレットモードで確認。
- rolloutStateはpush直後IN_PROGRESSのままのことがあり、稀にfailedTasks:1〜2が一時的に出ることもある（特に毎朝JST 05:00の自動再デプロイと重なるタイミング）。コンテナ自体のログにエラーがなければロールアウト中の一時的な入れ替わりとして扱ってよく、1〜2分待って再確認する。createdAt が05:00前後のデプロイは、自動再デプロイの可能性がある。今回のpushの時刻と見比べて判断する（2026-10-11の確認で createdAt が 05:00:37 になり、区別がつきにくかった）。
- 2026-10-14 05:00 台の確認では、createdAt が自動再デプロイの時刻（05:00:37）で、pushのデプロイは既に置き換わっていた。describe-services の events[0:12] で、pushの後に deployment completed が出ていて、failed や rolling back がないことを、時系列で見て判断した（2026-10-11の件と同じ状況）。
- 【2026-12-01追加】push直後の describe-services の結果だけでは、今回のpushの分か、前の分か、判断できないことがある（2026-12-01、結果が1件の COMPLETED だけで、createdAt をpushの時刻と見比べられなかった）。「同じコマンドをもう一度」と案内すると、デプロイのやり直しと取り違えられる（実際に指摘を受けた）。反映の確認は、まず、本番の画面で、今回足した要素が出ているか（Command＋Shift＋R で再読み込み）を見る。画面で確認できないときだけ、events[0:6] を1回見る。デプロイは、pushの1回だけで、確認のために再度行わない。
- 【2026-11-30追加・上の項の補足】画面で確認できないときは、コミットの時刻と、PRIMARY の createdAt を見比べる。`cd ~/Downloads/myapp/japan-sleeve-system && echo "コミット: $(git log -1 --format=%cd --date=iso)" && aws ecs describe-services --cluster myapp-cluster --services prod-service-v2 --region ap-northeast-1 --no-cli-pager --query "services[0].deployments[].{id:id,status:status,rolloutState:rolloutState,createdAt:createdAt}"` を、1つのコマンドにして、createdAt がコミットより後で、rolloutState が COMPLETED なら、今回の分（2026-11-30、コミット f6a7443 の 10:18 に対して createdAt 10:23 で確認）。push の直後は、前の分が COMPLETED で見えることがある（2026-11-29、createdAt 01:30 が前の分で、のちに 02:32 の分に変わった）。毎朝05:00の自動再デプロイとは、createdAt で区別する。
- **【重要・2026-08解決済み】** 以前は「猶予期間0秒」「ヘルスチェックタイムアウト5秒」の2つの設定不備により、デプロイのたびに新タスクが不安定にfailedTasks化し、ロールアウトが長時間化する問題が繰り返し発生していた。以下の2点を恒久対応済み：
  - ① ECSサービスの`healthCheckGracePeriodSeconds`が0だった→**60秒に変更済み**
  - ② ALBターゲットグループ`prod-tg`のHealthCheckTimeoutSecondsが5秒だった→**10秒に変更済み**
  - この2点の対応後は、通常デプロイは数分程度で安定してCOMPLETEDになる。それでも異常に時間がかかる・failedTasksが出続ける場合は、上記の値が意図せず戻っていないか、または別の原因（ログ確認・ターゲットヘルス直接確認）を都度切り分けること。
  - 【2026-12-06追加】prod-tg を変更：ヘルスチェック間隔 30→15秒、正常判定 5→3回、異常判定 2→4回（起動の猶予は、従来と同じ）。登録解除の待ち時間 300→60秒。効果は、次の本番デプロイの所要時間で確認する。
- デプロイ失敗（GitHub Actionsビルドエラー）時は本番環境は前バージョンのまま稼働継続するためサービス断のリスクは低い。ただしDocker Hub側の一時的障害や、**Alpineパッケージリポジトリ（dl-cdn.alpinelinux.org）への接続エラー（`TLS: unspecified error`→`no such package`）による`apk add`失敗**も発生実績あり。コード起因のエラーメッセージ（TypeScript型エラー等）が出ていない場合は、まずGitHub Actions画面右上の「Re-run all jobs」で再実行し、解決するか確認する。
- **git commit時、コミット者情報未設定の警告（`Your name and email address were configured automatically...`）が頻出するが、コミット自体は正常に成立するため無視してよい。**

### GitHub認証
- リモートURLに`https://<user>:<PAT>@github.com/...`の形でPersonal Access Token（Classic、repo権限）を埋め込む運用。
- トークンが失効するとpush時に「Invalid username or token」エラーになる。その場合はGitHub（Settings → Tokens (classic) → Generate new token (classic) → repoにチェック）で新規トークンを発行してもらい、`git remote set-url origin https://cr8one:<新トークン>@github.com/cr8one/myapp.git`で更新する。
- トークンは平文でリモートURLに保存される点、セキュリティ上のリスクとして認識しておく（将来的にSSH鍵等への切替を検討の余地あり）。
- 【2026-11-25】トークンが失効して、push が「Invalid username or token」で失敗した（コミットは、ローカルに残っていた）。上の手順で、新規トークンを発行し、`git remote set-url` で更新したあと、`git push origin main` だけで成功した（コミットのやり直しは不要）。トークンは、チャットに貼らない。（上の「git push origin main」は、2026-12-07以降は拒否される。push するのは作業用ブランチか staging）
- PC持ち出し申請：申請時、次の順序に進んだ承認時、差戻し・却下時に、3択の確認ダイアログを実装した（経理精算の共通部品 send-mail-dialog.tsx を使用。メールの本体は lib/pc-takeout-mail.ts）。APIは send_mail === true のときだけ送る。承認完了の通知は作っていない。本番では、メールの確認を、すべて「送信せず」で試したため、実際のメール送信は未確認。
### メール送信規約
- nodemailer + SMTP（環境変数SMTP_HOST・SMTP_PORT・SMTP_USER・SMTP_PASS・SMTP_FROM、ECSタスク定義に設定済み）。`secure: true`、`port 465`固定パターンが標準。
- ステータス遷移を伴うメール送信機能を作る場合、エラーチェックはフロント側にも実装し、かつAPI側でも同じチェックを再実装する（二重チェック）。
- **【重要・2026-08確立】画面上の操作（承認・受付処理・申請など）でメールを送信する箇所は、必ず確認ダイアログ（送信して実行する／送信せず実行する／キャンセルの3択）を挟み、確認なしでメールが飛ぶ実装は絶対に作らない。** 過去に稟議書の「承認」「受付処理」で確認ダイアログなしのsend_mail: true固定になっていた不具合があり、テスト操作で現場に迷惑をかける事故につながった。新機能実装時は、メール送信を伴う全アクションについてこの点を都度チェックする。
- 証憑管理：登録時と、精査・検印の承認時は、3択の確認ダイアログを実装した。訂正・削除記録簿の依頼・承認・実施は、メールを送らない（2026-10-28の版）。送る機能を足すときは、3択のダイアログを必ず挟む。
- 経理精算：申請時、次の順序に進んだ承認時、差戻し・却下時に、3択の確認ダイアログを実装した（共通部品：src/components/accounting/send-mail-dialog.tsx。メールの本体は lib/accounting-slip-mail.ts）。APIは send_mail === true のときだけ送り、付いていなければ送らない。承認完了の通知は作っていない（2026-11-01、不要との判断）。

- **【新パターン・2026-08確立】複数承認者への同時通知**：同じ順序番号（step_order）の承認ステップが複数存在する場合、承認ルート・承認者設定にはstep_orderの重複を許容し、「同じstep_orderの承認者は順不同で承認可能、全員が承認完了した時点で次のstep_orderの承認者全員にまとめてメール通知」というロジックを標準パターンとする（稟議書の関連部・役員・社長承認で採用。承認可否判定は「自分より小さいstep_orderが全て承認済みか」で行う）。
- **イレギュラートレイ発注書の承認依頼は、順番ごとの通知ではなく、全ステップの承認者へ一斉に送る（同じアドレスは1通）。send_mail === true のときだけ送信し、指定がなければ送らない。送信に失敗しても、承認依頼は止めない。
- **【新パターン・2026-08確立】承認ステップの可変編集**：マスタ（ユーザーごとの承認者設定・共通承認ルート）はあくまで申請時の入力補助として扱い、実際の承認ステップは申請のたびにフロント側でその場で追加・削除・編集した上でAPIに明示的なapproval_steps配列として送信し、スナップショットとして保存する方式を標準パターンとする（稟議書の新規作成・受付処理画面で採用）。
- 【2026-11-01】経理精算は、上の標準パターンとは違い、承認ステップを、申請時にサーバー側が、マスタ（ユーザーマスタの承認者設定＋電子申請マスタの経理精算共通承認者設定）から自動で作る（画面で追加・削除・編集して送る方式にはしていない。承認者の改ざんを避けるため）。必要になれば、申請の前に、画面で調整できるようにする変更を足せる。
- **【新パターン・2026-09-25確立】用途別メール設定の複数カテゴリ管理：1つの機能に対して用途別（依頼用／完了用など）かつ条件分岐（台紙データ作成用／抜き型データとして用、など）で異なる宛先・テンプレートが必要な場合、マスタテーブル（MCadMailRecipient/MCadMailTemplate）にcategoryフィールド（デフォルト値で既存データを後方互換に保つ）を追加し、API・UIともに?category=xxxで絞り込む方式を標準とする。参考実装：src/lib/cad/mail-categories.ts、CAD/台紙マスタ画面のメール設定タブ（カテゴリ切り替えボタンUI）。

### デバッグ手法
- 本番環境のエラー確認は`aws logs tail /ecs/myapp-task --since 15m --region ap-northeast-1 --no-cli-pager`で行う。特定文言で絞り込む場合は`| grep -i "キーワード"`を末尾に付ける。
- 原因がスキーマ・生成物のズレなのか、それとも別の実装ミスなのかを切り分けたい場合、`entrypoint.sh`に一時的な確認ログを仕込み、デプロイして起動ログで確認する手法が有効。原因特定後は必ずデバッグ用ログを削除すること。
- Dockerfileにgitコミットハッシュを埋め込む（`RUN git rev-parse HEAD > .git-commit`）と、今動いているコンテナがどのコミットからビルドされたものか後から確認しやすい。【2026-12-07・要確認】.dockerignore に .git が入っているため、docker build の中では git rev-parse HEAD が失敗し、.git-commit は常に unknown になっている可能性が高い（未確認）。新方式では、イメージのタグがコミットSHAなので、それで確認できる。
- **エラーが一切出ないのに機能が動かない（結果が空になる等）場合、「サーバー側で例外が起きて握りつぶされている」ではなく「処理は正常終了したが中身が空だった」というケースを疑う**。
- **本番で「たまに成功する」というような不安定な挙動は、偶然の相関である可能性が高く、実際にはタイムアウトが絡んでいることが多い**。ALB・CloudFrontそれぞれに独立したタイムアウト設定があるため、両方を確認すること。
- デプロイのロールアウトが不安定・長時間化している場合は、まず上記「デプロイ」節の【重要・解決済み】の2設定（`healthCheckGracePeriodSeconds`／`HealthCheckTimeoutSeconds`）が意図せず戻っていないか確認すること。
- 【2026-11-03】zsh では、`set -- $u` のような、空白での変数の分割が効かない（bash と違い、分割されない）。curl で複数のAPIを試すループを、この形で書くと、「DELETE /api/…」という1つの文字列が、そのまま curl に渡り、URLの末尾に %20 が付いて、API本体まで届かず、308→404になる（試験が無効になった）。zsh では、1本ずつ、方法とパスを、直接書く。
- 【2026-11-03】ブラウザの Console で試す fetch のコードを、ターミナルに貼ると、zsh が parse error を出す（リクエストは送られない）。Chrome では、ログイン後の画面で Option＋Command＋J で Console を開いて貼る（「貼り付けを許可」の警告が出たら、allow pasting と打ってから貼る）。一般ユーザーで、403が返るかの確認は、この方法で行った。
- 【2026-11-09】本番で、画面に「保存に失敗しました」とだけ出る（理由が出ない）ときは、サーバーが理由の文章を返せず、500になっている。Chrome の開発者ツール（Option＋Command＋I）の Network タブで、赤い行の Status Code と Response を見ると、サーバー側の例外かどうかを切り分けられる。このとき aws logs tail は空で、原因が見えなかった（④の2026-11-09の項）。システム管理者だけが使うAPIは、catch で、例外の種類とメッセージの最後の1行を画面に返す形にすると、原因をすぐ特定できる（api/users/[id]/takeout-devices/route.ts の errorResponse。原因は、配列形式の $transaction だった。行81）。
- 【2026-11-09】画面に「保存しました」と出たのに、開き直すと空に見えるときは、読み出しのAPIのURLを、ログイン済みのブラウザの新しいタブで直接開いて、JSONを見る（空の配列か、データが出るか）。DBに残っていないのか、画面の見え方なのかを、切り分けられる（今回は、画面の操作の取り違えだった）。

### WAF・タイムアウト対策
- 大量データPOSTはWAF(403)またはALB/ECSタイムアウト(60秒・504)に引っかかる。CSVインポートの正しいパターン：フロント→S3にpresigned URLでPUT→フロントがAPIに`{ key, offset }`のみPOST→APIがS3から読み込み・offsetから100件処理→`{ ok, count, total, done }`を返す→フロントがdone:trueまでoffsetを進めてループ。
- xlsxの大量インポート（19,000行台）は、最初の解析だけでメモリ（rss）を約500MB使う。タスクメモリ512MBでは不足し、OutOfMemoryError で停止した。2026-10-02に2GBへ増量し、使用量は約650MBに収まった。
- readXlsxWorkbook(buf, onlySheets?) で、必要なシートだけを解析する。解析済みの行は、メモリに30分キャッシュする（offset 0 では必ずS3から取り直し、最後の100件の処理後に破棄）。
- CSVエクスポートのContent-Dispositionヘッダーのfilenameは必ずASCII文字にすること（日本語不可、500エラーになる）。
- PDF等をブラウザで直接表示させたい場合はContent-Dispositionを`inline`にする（`attachment`だと`target="_blank"`をつけても強制ダウンロードになる）。
- ダウンロード専用（ブラウザで開かずに保存）にしたいときは、署名付きURLの作成時に ResponseContentDisposition へ attachment; filename*=UTF-8''（URLエンコードした名前）を指定する。参考：src/app/api/voucher/signed-url/route.ts（download_name を渡したとき）。
- **重い同期処理を1リクエストで完結させる場合、ALBだけでなくCloudFrontのオリジンレスポンスタイムアウトも確認すること**。CloudFront設定変更は`get-distribution-config`でETag取得→JSONを書き換え→`update-distribution --if-match <ETag>`で行う。

### Bedrock関連の注意事項
- Anthropicモデルは初回利用前にBedrockコンソール「モデルカタログ」→対象モデル詳細ページ→「Submit use case details」フォームの提出が必須（アカウント単位で1回）。
- モデルIDはinference profile（例：`global.anthropic.claude-sonnet-5`）を使う必要がある場合がある。
- 新しいAnthropicモデルは初回呼び出し時に自動サブスクライブが走るため、`aws-marketplace:ViewSubscriptions`・`Subscribe`・`Unsubscribe`のIAM権限が別途必要。

### スキャンPDFのOCR・画像化に関する注意事項
- スキャナー由来のPDFはCCITTFaxDecode（白黒二値）とDCTDecode（カラー）が案件によって混在する。
- `pdfjs-dist` + `@napi-rs/canvas`方式はCCITTFaxDecode形式で白紙のまま描画完了してしまう既知の癖がある。
- 確実な変換にはPoppler（`pdftoppm`コマンド）に一本化するのが安全。
- 証憑管理のOCR（src/app/api/voucher/ocr/route.ts）は、PDFは pdftoppm で1ページ目を画像化し、PNG・JPEG は sharp で向きを直して縮小してから、Bedrock（global.anthropic.claude-sonnet-5）に渡す。書類区分は、書類区分マスタの値から選ばせ、日付・金額は形式を確かめて、不正なら空で返す。

### 【重要・2026-09追加】紙帳票の電子化・承認フロー実装の標準パターン

今後、他の紙帳票（作業標準書・業務報告書等）を電子化する際も、本スレッドで確立した以下の手順を踏襲する。

1. **紙の見本を入手する。** スキャンPDF・画像・Illustratorファイル（.ai。PDF互換形式なのでそのまま解析可）いずれでも可。スキャンPDFはフォントが埋め込まれておらず文字が表示できないことが多い（pdftotext/pdftoppmで"No font in show"エラー）。その場合、`apt-get install ghostscript fonts-noto-cjk`を実行し、`gs -dNOPAUSE -dBATCH -sDEVICE=png16m -r200 -sOutputFile=out.png ファイル`で再描画すると文字が正しく表示される（pdftoppm/pdftocairoでは駄目だった実績あり）。
2. **再描画した画像をPython（PIL/numpy）でピクセル解析し、罫線の位置・間隔を実測してmm単位の正確な寸法（余白・行の高さ・列幅・罫線間隔）を割り出す。** 目視での「だいたいこのくらい」は高確率で構造を誤る（本スレッドでも「起案部の表」と「社長/役員/関連部の表」の上下位置を一度取り違えた実績あり）ので、実測値に基づいて設計すること。
3. **PDF実装（@react-pdf/renderer）は、本番に反映する前に、この環境（Claudeのサンドボックス）内でNode.js＋@react-pdf/rendererを直接インストールし、テストレンダリング→pdftocairoで画像化→視覚確認、のサイクルを回してから本番コードに反映する。** 日本語フォントは`/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc`などのTTCファイルからfontToolsで単体otf/ttfを抽出して使う。
4. **react-pdfは日本語（CJK、スペース無しの連続文字列）の自動改行時に不要なハイフン「-」を行末に挿入するバグがある。** `Font.registerHyphenationCallback`や`hyphenationCallback` propでは解消できないため、文字幅（フォントサイズ×0.3528mm、全角1文字=フォントサイズ相当、半角0.5倍）から手動で改行位置を計算し、あらかじめ`\n`を挿入したテキストを渡す方式で回避する。
5. **罫線は、細い View の矩形ではなく、Svg＋Line（stroke）で描く（矩形だと、表示環境で細い線が薄く、または消えて見える）。位置指定は mm 単位が使える。長い文字列は、枠に収まる文字サイズまで縮小して手動改行する（fitText）。
6. **Web画面側は、PDFと同じmm単位の罫線シート的レイアウトをCSSで再現する専用プレビューコンポーネント（例：RingiPaperPreview.tsx）を1つ作り、詳細画面・新規作成画面・編集フォームで共通して使い回す。** プレビューは「確認用」の位置づけとし、実際の入力・操作はプレビューの外側（別カラムのフォーム・操作パネル）で行う。画面が縦長になりすぎるため、フォーム側を広く・プレビュー側はzoomで縮小表示するとバランスが良い（本スレッドの実績：`zoom: 0.55`）。
7. **承認欄など紙面上は固定枠（例：本部長/部長/次長/課長の4枠）でも、システム上は実際の承認ステップ数に応じた可変列に置き換える。** 役職名は常時表示・氏名や印影は承認済みになった時だけ表示、というのが基本パターン。並び順は「最初の承認者が右端、以降は右から左に詰まっていく」（歴史的な決裁文化に合わせた見た目）で統一し、同一区分に複数承認者がいる場合は承認日時の新しい順に右から詰める。経理精算のPDFは、承認者がいない下書きでも、紙と同じ数の押印枠を、最低限いつも描き、承認者が多いときだけ、枠を狭める（2026-11-15）。見本に役職名の帯がない書類（御得意先接待承認書）は、枠の中は、印影（無ければ氏名）だけにする。
8. **承認印は、ユーザーマスタに登録された印影画像（inkanImageKey、S3署名付きURLで取得）があればそれを表示し、無ければ承認者名をテキスト表示するフォールバックにする。**
9. **メール送信を伴う操作は、既存ルール通り必ず確認ダイアログ（送信して実行する／送信せず実行する／キャンセルの3択）を挟む。**
10. **入力フォームは項目を細分化しすぎず、システム上の連携が必要な項目（承認ルートに紐づく担当者選択等）だけ独立させ、それ以外（目的・依頼先・費用など）は1つの自由記述欄にまとめた方が、紙の運用に近く現場の受け入れも良い。**
11. **react-pdf で、Noto Sans CJK JP の文字を枠の中に置くときの注意（2026-11-02）。** このフォントは、行の高さが文字サイズの約1.45倍ある。枠が低い（高さ約15pt）のに、高さ固定の View に justifyContent: center で置くと、文字が入らないと判断されて、文字が丸ごと描かれない（上の枠の文字が、PDFに入らなかった）。対処：Text に lineHeight: 1 を付け、枠の高さに頼らず、枠の中心から 0.81em 上に、行の上端を置く（INK_CENTER=0.81。漢字の絵の中心が、行の上端から約0.8em下に描かれる実測値。TripExpensePdf.tsx の Cell）。本番の public/NotoSansJP.otf（16,467,736バイト）は、検証に使った字体（Noto Sans CJK JP の日本語の面、16,467,712バイト）と、同じ設計。
12. 経理精算のPDFでは、6（Webの紙様式プレビュー）を作らなかった。詳細画面はカード表示で、紙様式は「PDFを開く」ボタンで見せる（PDFと画面の2か所で、同じ見た目を保つ手間を避けたため）。7のうち、「同じ区分に複数の承認者がいるときの、承認日時の新しい順」は未対応。10（入力フォームを細分化しすぎない）に対して、経理精算では、依頼により「出張区域」と「出張目的」を分けた（出張区域は、マスタの候補を使うため）。
13. 電子申請に新しいサービスを足すときの触る場所（2026-11-08、PC持ち出し申請で実施）：①スキーマ（申請・承認ステップ・履歴の3テーブル。snake_case、@map なし。選択肢が変わりやすい項目は Json の列にする）とマイグレーション、単独の npx prisma generate ②DB管理の許可リスト（lib/db-management/schema-groups.ts の eapp グループ）③lib：定数と状態、閲覧の判定（経理精算の accounting-slip-access.ts が手本）、承認ステップを作る処理と承認待ちの数え方、操作の共通チェック、入力チェック、メール ④API：一覧・作成、[id] の取得・編集・削除、取り下げ、承認、差戻し・却下 ⑤画面：一覧・新規・詳細・編集 ⑥サイドバー（components/sidebar.tsx の電子申請の子メニュー）と、電子申請トップ（dashboard/eapp/page.tsx の件数、EAppDashboardClient.tsx の Stats とカード）⑦ユーザーマスタの承認者設定のボタン（users/page.tsx。承認者設定のAPIは区分を検証しないので、画面にボタンを足すだけで保存できる）⑧電子申請マスタの共通承認者設定のタブ（eapp/masters/page.tsx の、タブの型2か所・TAB_SERVICE_TYPE・TAB_DESCRIPTION・isRouteTab・タブのボタン。承認ルートのAPIも区分を検証しない）。
14. 経理精算のPDF（react-pdf）の共通仕様（2026-11-15〜21）：①下書き・承認の途中でも、見てよい人は、いつでも出力できる（取得APIの can_pdf）。②印影は、円の直径9.5mm（src/lib/pdf-stamp.ts の stampSizeMm）。ユーザーマスタの印影は、円が画像いっぱいの正方形（四隅は透明）で保存されているので、画像の一辺＝円の直径になる。承認系のPDFは、この部品を使う。③承認印の下に、日付は載せない。④押印枠は、紙と同じ数を、承認者がいなくても、いつも描く（承認者が多いときだけ、枠を狭める）。⑤用紙いっぱいの罫線の図（Svg）は、高さを用紙より1pt小さくする（viewBox も同じだけ小さくして、1mmの長さを変えない）。用紙と同じ高さだと、「SVG can't wrap between pages and it's bigger than available page height」の警告が出て、罫線だけの1ページ目と、文字だけの2ページ目に分かれる（仮払金請求受領書で発生。2026-11-21）。Page に wrap={false} を付けると、高さ0のPDFになるので使えない。仮払金請求受領書と御得意先接待承認書の部品は、この形。A5横の出張旅費精算書と飲食費及び仮払精算書は、この形にしていないが、2ページには分かれていない。新しい書式は、最初から、この形にする。
15. 新しい書式のPDFを作るときの進め方（2026-11-21）：本番に出す前に、Claude側の作業環境で、@react-pdf/renderer と日本語フォント（/usr/share/fonts/truetype/fonts-japanese-gothic.ttf を NotoSansJP として登録）を使い、本物の部品と同じ内容を作って、ページ数（pdfinfo）と見た目を確かめる（npmのレジストリは許可されている）。罫線は、見本（200dpiのスキャン）を、画像として読んで、横線・縦線の位置を実測し、実寸（1pxあたり25.4/200mm）で再現する。見本に手書きの寸法（cm）があれば、実測と照らして確かめる。
16. 見積書の入力画面は、6（Webの紙様式プレビューは確認用で、入力は別カラムのフォームで行う）を採らず、入力の表そのものを、FileMakerの紙面と同じ並びにした（2026-12-01。FileMakerに慣れたユーザーが多く、画面の見た目を大きく変えたくないため）。紙面イメージ（estimate-paper.tsx）は、ボタンで切り替える、表示のみの確認用で、PDFとは別（出力の作り込みは、後回し）。紙面の寸法は、スクリーンショットからの目測で、2〜3の実測は、していない。

### 【重要・2026-09追加】xlsxエクスポート・インポートの標準パターン

- 複数テーブルにまたがるデータのエクスポート・インポート機能を作る際、ZIP＋複数CSVではなく単一xlsxファイル＋複数シート構成を標準とする（xlsxはファイル自体が複数シートを持てるためZIPライブラリが不要になる）。共通処理はsrc/lib/xlsx-io.ts（buildXlsxWorkbook/readXlsxWorkbook）に集約済みなので、新規実装時はここを流用する。xlsxの読み込みライブラリはxlsx（SheetJS）に統一されている。インポートの更新方式は、バックアップ／環境間移行用途を想定する場合「ID基準のアップサート（ID空欄→新規作成、IDあり→更新）」を基本パターンとする。一意キーが存在しないテーブル（例：CAD作業履歴）をインポート対象にする場合、upsertではなく常に新規追加（作成専用）とする実装も許容パターンとする（2026-09-23実装）。現行システムからの移行で、外部キーのIDが変わる場合は、IDではなく業務キー（管理No.）で紐づける列を追加する（使用予定情報の「発注書管理No.」）。見つからない行はスキップし、取り込みは親→子の順。件数が少ない移行用は、S3経由ではなく、直接アップロードでもよい。
- 【2026-11-29〜30追加・参考実装】会社管理（src/app/api/dev/companies/export と import）と案件管理（src/app/api/dev/projects/export と import）が、この標準パターンの実装（4シートずつ。ID基準で更新。取り込みは、FormData＋offset・limit＋50件ずつの繰り返し）。ZIP＋CSV から xlsx に切り替えると、旧形式は取り込めなくなるため、切り替えのデプロイの前に、本番の旧画面から、最後のZIPを書き出して保管してもらう。子シートの行を、親の行に結ぶときは、IDを優先し、IDが空の新規の親は、名前（会社名・案件名）で結ぶ。マスタの名前で結ぶ紐づけ（種別・年度）で、マスタにない名前は、黙って飛ばさず、エラーの結果に出す。会社・案件に項目を足すときは、下の「既存テーブルにフィールドを追加する際のチェックリスト」④のとおり、export と import の両方も直す。
- 「時刻指定／ざっくりした時間帯」を併用したい納期系フィールドは、desired_time_kbn（Int, 0:未指定/1:時刻指定/2:AM/3:PM/4:中）＋desired_time（String?、時刻指定時のみ使用）の2フィールド構成を標準とする。ソート・表示用のヘルパー関数はsrc/lib/desired-time.ts（desiredTimeSortKey/desiredTimeLabel/parseDesiredTimeLabel）に集約済み、UIはsrc/components/desired-time-input.tsxのDesiredTimeInputを使う（CAD依頼書・DXF依頼書で採用）。一覧ソートに使う場合は代表値を保持するdesired_time_sortカラムを別途持たせ、保存時に計算して書き込む。1レコードが複数の希望納期ペアを持つ場合（例：DXF変換依頼書のDXF変換自体の希望納期と、目的が台紙データ作成の場合の台紙作成希望納期）は、daishi_のような接頭辞を付けて同じ3フィールド構成をもう1組追加する方式で対応した（2026-09-25）。
- 2026-10-11：依頼するときの必須チェックに、希望納期の区分が「未指定」ならエラー、「時刻指定」で時刻が空ならエラー、を追加した（詳細画面の依頼ボタンと request-mail/route.ts の両方）。スケジューラー（CAD作業予定）が納期から配置するため。スケジューラーでは、区分を締切時刻に変換して使う（時刻指定は指定時刻、AMは12:00、PMは18:00、中は24:00）。desired_time_sort の代表値（12:01など）は並べ替え専用で、スケジューラーでは使わない。
- **【重要・2026-09-29追加】既存テーブルにフィールドを追加する際のチェックリスト**：「①Prismaスキーマ＋マイグレーション」「②API（GET/POST/PUT）」「③画面（一覧表示・フォーム入力）」「④（対象テーブルにExcel入出力がある場合）共通ヘッダー定義・エクスポート・インポート・テンプレートの4ファイル」の4点セットを必ず確認する。本スレッドでは「DBのみでいいか」とユーザーに確認したところ「内容で判断してほしい」との回答だったため①のみ実施したが、フィールド追加は本来③・④まで含めて一体のはずであり、画面に未反映のまま「完了しました」と報告してユーザーを混乱させる事故があった。フィールド追加の依頼を受けたら、特に指示がない限り①〜④すべてを一体の作業として進める。
- 2026-10-04の usage_group 追加では、①〜④をすべて実施した。インポートは、「列のない古いExcelで、既存値を上書きしない」書き方（"列名" in row の判定）にした。
- 2026-10-08の部門コード追加でも、①〜④をすべて実施した。インポートは「列がない古いExcelでは更新しない」書き方で、数字1〜3桁を3桁に補う。
- 【2026-10-10確立】依頼後にロックされる本体に、あとから別の担当者（オペレーター）が入力する項目を足す場合は、本体に列を足さず、別テーブル（1対1、request_id に一意制約）にする。ロック、履歴の分類、複製、Excel入出力への例外処理を避けるため。例：t_cad_work_times、t_cad_schedule_placements。
- 日付の扱い：依頼書の希望納期日は new Date("YYYY-MM-DD") でUTCの0時として保存されるため、日付の文字列に戻すときは toISOString().slice(0, 10) を使う（日本時間のローカル時刻で取り出すとずれる）。スケジューラーは、日付を「1970年1月1日からの日数」、時刻を「その日の0時からの分」で持つ（lib/cad/schedule.ts）。稼働ルールと個別変更の日付は、日付型ではなく String（YYYY-MM-DD）で保存する。

### 【重要・2026-09-07追加】ユーザー選択UIの標準パターン（汎用モーダルコンポーネント）

今後、ユーザーマスタから人を選ばせるあらゆる画面（承認者・利用者・担当者等）は、以下の共通コンポーネント（`src/components/ui/searchable-select-modal.tsx`）を使う。

- `SelectOption`型は`{id, label, sublabel?, kana?}`。`kana`は頭文字フィルタ用（ユーザーの場合は`furiganaLastName`を渡す）
- **SingleSelectModal**（ID参照・単一選択、ドロップダウンの完全代替）：`indexFilter` propで頭文字（あ/か/さ...わ、全）ボタンによる絞り込みを追加可能。稟議書の承認者選択等で使用
- **SearchAssistInput**（自由記述＋検索モーダルからの転記、ID参照ではなくテキストのスナップショット方式）：ユーザーマスタに無い人物（例：共有PC等）も自由記述で対応できる必要がある場面で使用。端末管理の利用者欄で使用
- SelectOption.group? と、SearchAssistInput の groupFilter（文字列の配列）を追加した。指定した画面だけ、種別の絞り込みボタン（全＋指定値。「その他」は指定値以外すべて）を出す。CAD依頼書の使用トレイで使用。指定しない画面は、従来どおり。
- **MultiSearchAssistInput**（複数選択＋選んだ順にカンマ区切りでテキスト反映、自由記述併用）：連名等、複数人を選ばせつつ自由な微調整も残したい場面で使用。稟議書の起案者欄で使用
- 頭文字フィルタ（`indexFilter`）はひらがな基準で判定するが、`furiganaLastName`の実データはカタカナで保存されているため、内部でカタカナ→ひらがな変換（`toHiragana`関数）してから比較する
- `indexFilter`使用時はモーダルの高さを`h-[70vh]`に固定し、絞り込み件数に関わらずリスト部分のみがスクロールする（未使用時は`max-h-[70vh]`で可変のまま）
- 選択肢が少ない（5〜6個程度）自由記述＋候補選択欄には、src/components/ui/autocomplete-input.tsxのAutocompleteInputを使う（searchable-select-modal.tsxのモーダル系は選択肢が多い場合向け、使い分けの目安は概ね10件以上かどうか）。フォーカス時に全件表示、入力中は部分一致でリアルタイム絞り込み。実装上の注意点：①独自スタイルはcn(baseClasses, className)でマージすること（classNameで完全上書きすると既存Inputコンポーネントの標準スタイル・幅が失われる）、②絞り込みに使う検索語は「入力欄の確定値（value）」とは別の内部state（query）として持つこと（同じ変数で扱うと、一度選択した後は自分自身の文字列にしか部分一致せず、事実上「消さないと候補が出ない」状態に戻ってしまう）。

### 【重要・2026-09-07追加】日本語文字列のソート順に関する既知の問題と対処法

AuroraのデータベースのデフォルトCollation（照合順序）はen_US.UTF-8（glibcロケール）になっており、日本語（特にカタカナ・ひらがなの五十音順）を正しくソートできない。PrismaのorderByでふりがな等を昇順指定しても、五十音順にならず「複数の正しい昇順ブロックが連結されたような」不可解な並びになる（パラレルクエリやキャッシュの問題ではなく、Postgres/Auroraの照合順序そのものの問題）。

対処法：PrismaのorderByオブジェクト指定ではCollationを指定できないため、`COLLATE "und-x-icu"`（ICU照合順序）を明示した生SQL（`prisma.$queryRawUnsafe`）でIDのみを正しい順序で取得し、その順序に沿って通常のfindMany結果（Mapで引き当て）を並べ替える方式で回避する。他の画面（部署一覧・取引先一覧等）で日本語の並び順がおかしいと感じた場合も、同じ手法で対処可能。
【2026-11-29〜30追記】生SQL（$queryRawUnsafe）の中身は、ビルド（npm run build）では検査されない。列名やテーブル名を間違えても、ビルドは通り、本番で、その画面だけが開けなくなる。本番に出す前に、同じSQLを、ローカルDBで `npx prisma db execute --stdin` に流して、`Script executed successfully.` と出ることを確かめる（LIMIT 3 を付ける。結果の行は表示されない）。列名は、テーブルによって、camelCase のものと、@map で snake_case にしたものが混ざる（BPMS：dev_companies のフリガナは "nameKana"、dev_company_contacts は name_kana）。必ず schema.prisma の @map を見て決める。フリガナの昇順で、空を末尾にする書き方：ORDER BY NULLIF(列, '') COLLATE "und-x-icu" ASC NULLS LAST, name COLLATE "und-x-icu" ASC

ユーザーの組織順ソート（拠点・部署・グループ・雇用区分・役職・社員番号）は、src/lib/user-org-sort.ts に共通化した（sortByOrg）。/api/users/list?sort=org で組織順に返す（指定なしはふりがな順）。users/route.ts も、この共通関数を使う。画面でユーザー選択肢を組織順にしたいときは、?sort=org を付ける。

### その他規約
- shadcn/uiの`<Select>`は型問題あり → ネイティブ`<select>`を使用
- 【2026-11-07確認】src/components/ui/select.tsx（Base UI 系の Select 部品）は、tsx のどのファイルからも読み込まれていない（grep で0件）。選択欄は、ネイティブの select で作り、見た目は既存の画面（クラス h-8 border rounded px-2 text-sm bg-white など）に合わせる。
- `autoComplete="off"`を全フォーム入力に設定
- UIパターン：モーダルよりページ遷移を優先。各モジュールのトップは「ダッシュボード画面」とし、実データ一覧・編集ページはその子ページとして分離する。
- 一覧画面は原則、table-fixed＋colgroupのリスト形式を標準とする。BPMSの一覧4画面（会社・展示会・案件・種別）も、2026-10-13〜15に表形式へ統一した。携帯で横スクロールさせる一覧は、min-w 付きの表を overflow-x-auto の枠で囲む。
- isAdminはサーバーコンポーネントからpropsで渡す方針だが、"use client"で直接ページになっている画面では`fetch("/api/auth/session")`でセッション情報を取得しロール判定する方式を代替パターンとして採用。
- ページネーションAPIは`{ records, total }`形式で返す。
- 新規ディレクトリ作成を伴うAPI/ページ追加時は、`mkdir -p ... && cat > ... << 'EOF'`のように必ず1コマンドにまとめて提示する。
- **画像アップロード＋リサイズの標準パターン**：formDataでファイルを受け取り、sharpでリサイズ・必要に応じて`.png()`で透過PNG化した上でS3保存する。プレビュー表示は既存の署名付きURL取得APIを流用してよい。
- 一覧画面のローディング表示の標準パターン：一覧データ取得用のstateはloading（フォーム送信中用）とは別にfetchingとして新設し、初期値は必ずtrueにする。一覧描画部分は{fetching ? <p className="animate-pulse">読み込み中...</p> : list.length === 0 ? <空メッセージ> : <一覧>}という3分岐にする。初期値をfalseのままにすると、データ取得完了前に一瞬「登録されていません」が表示される不具合になる（2026-09にproducts/parts/棚在庫/保管台帳/prinser得意先/DLMS型条件タブの6画面で発見・修正済み）。新規一覧画面を作る際は必ずこのパターンに従う。
- 【2026-10-13確立】携帯画面対応の標準パターン：
  - 切り替えは Tailwind の md（768px）。PC幅の見た目を変えないよう、必ず md: 付きで書く。
  - 外側の余白は p-4 md:p-8。見出し行は flex-wrap gap-2 にして、携帯で折り返せるようにする。
  - 入力欄の2列・3列は grid-cols-1 md:grid-cols-2（3列は md:grid-cols-3）。grid-cols-1 にしたら、中の col-span-N も md:col-span-N に直す（残すと携帯で幅が崩れる）。置換後は grep -n -E "(^|[^:])grid-cols-2|(^|[^:])col-span-" で置き忘れを確認する（2026-10-14、会社詳細の表示側で見落とした）。姓・名のように携帯でも横に並べたい項目や、チェックボックスの一覧（展示会の来場者）は、2列のままにする。
  - 表は、枠を overflow-x-auto、表を min-w-[…px] にして、携帯では横スクロールさせる。
  - 携帯で隠すボタンは、Button に className="hidden md:inline-flex" を渡す（Button は className を受け取る）。対象は、CSV・Excel操作、全件削除、行の「詳細」「削除」など、PC前提または誤タップの影響が大きい操作。
  - 携帯で公開するサービスを増やす手順：DB管理画面から m_mobile_service_settings に、service_key（メニューの icon 名）と enabled=true の行を追加する。公開前に、そのサービスの画面を、上の方針で携帯向けに調整しておく。
  - 携帯メニューの権限判定は、閲覧権限（xxxView）だけを見る。
  - 【2026-11-29追加・進め方】①運用や権限の前提（誰が経理担当か、など）は、ユーザーに聞く前に、まず引き継ぎドキュメントを読み、なければ grep で実際のコードを確認する（2026-11-21、支払の入力欄が出なかった件で、先に運用を聞いてしまい、ご指摘を受けた。答えは、ユーザーマスタの担当区分「経理担当」だった）。②頼まれた範囲を、勝手に広げない（2026-11-15、「入力欄を起案者に出さない」を「値も起案者に隠す」に広げて、サーバー側の処理まで作り、同日、撤回した）。作る前に、範囲を言い直して、確認する。③画面の確認を頼む前に、そのコードが本番にデプロイ済みかを、必ず確かめる（確認の依頼が、無駄になる）。④同じPCで、複数人が作業しているため、git status に、自分の作業と関係ない変更（見積書など）が混ざることがある。取り上げず、いつもどおり、今回の作業のファイルを git add で指定して出す。別の方のコミットに、こちらの作業のファイルが含まれて、出荷されることもある（2026-11-24、見積書のコミットに、御得意先接待承認書の一式が含まれた）。git status が、想定より少ないときは、git log -3 -- ＜ファイル＞ で、すでにコミットされていないか確認する。
  - 【2026-11-18追加】型チェック（npx tsc --noEmit）だけが、.next/dev/types/validator.ts のエラー（TS2809 など。書きかけのつぎはぎの状態）で失敗することがある。自分のコードのエラーではない。開発サーバーを止めても直らなかった。rm -rf .next/dev で直る（自動で作り直される。ソースには影響しない）。

### S3クライアント設定（必須）
```typescript
const s3 = new S3Client({
  region: "ap-northeast-1",
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
})
```

### 環境切り替え時の標準コマンド（1発コピペ）
```
cd ~/Downloads/myapp/japan-sleeve-system && git switch main && git pull origin main && npm install && npx prisma generate && npx prisma migrate deploy && npm run build
```
- 【2026-12-07追加】GitHub Codespaces（.devcontainer。Node 24＋PostgreSQL 17、2コア。2026-12-16に20から更新）が使える。AWSのキーは入れない（AWS操作は手元のMacで）。確認は npm run build だけ（起動して画面を見ない）。使い終わったら必ず停止する（Stop Current Codespace）。無料枠は、個人のGitHub Freeで、月120コア時間とストレージ15GB（公式の説明。2026-12時点）。
- 初回は prisma generate が走らず、ビルドが Can't resolve '@/generated/prisma' で失敗した。対策に postStartCommand を足した（効果は未確認）。初回のビルド中にChromeが1回落ちた（原因は不明）。使用量（コア時間）は、まだ画面に出ていない。
- マイグレーション履歴ズレが起きた場合：`npx prisma migrate resolve --applied <migration_name>`。それでもズレる場合は`npx prisma migrate reset --force`（ローカルDB全データ削除・全マイグレーション再適用）。
- git pullでコンフリクトした場合：手動でマーカーを解消し、重複定義（型・関数・state）がないか確認してから`git add -A && git commit --no-edit`。
- git pullで「untracked working tree files would be overwritten by merge」エラーが出た場合：該当ファイル（多くはフォント等の手動配置ファイル）を`mv 対象ファイル ~/バックアップ名`で一旦退避してからgit pullし、pull後にdiffで内容が同一か確認する。
- 端末切り替え時、ローカルに前回の未コミット変更が残っていてpullできない場合：`git fetch origin && git reset --hard origin/main && git clean -fd`（未コミットの変更は失われるため、重要な変更は必ずコミットしてから端末を移動する）。
- ローカルDB（`postgresql://postgres:postgres@localhost:5432/japan_sleeve_db`）はマスタデータ等が本番と同期していないため、**本番データの確認・動作確認が必要な場合はローカルDBやPrisma Studio（ローカル接続）を使わず、必ずブラウザで本番画面を直接開いて確認する**。この誤りを繰り返し指摘された実績があるため特に注意。
- 【2026-11-14追加】画面や動作を確認するために、`npm run dev` でローカルのアプリを起動する手順は出さない（ユーザーは、ローカルでの確認を望まない）。実装のあとは、`npm run build` で型検査だけして、そのままデプロイし、本番の画面で確認する。本番で試すもの（取り込みなど）は、「確認（書き込まない）」のように、書き込みなしで試せる作りにする。
- 本番で、締め作業のように元に戻せない操作を試すときは、実運用と重ならない遠い未来の提出月（例：209901）で確認し、終わったらDB管理から削除する。
- **`npm run dev`実行時、既に別プロセスが同じポートで動いている場合、`.next/dev/lock`のロック競合で起動に失敗することがある**。その場合は`lsof -ti:3000,3001 | xargs kill -9`と`rm -f .next/dev/lock`で解消してから再起動する。
- kill する前に、`ps -p 17979 -o pid,command` のように、表示された PID（Port 3000 is in use by process 17979 の数字）が next dev のプロセスかを確認する（2026-10-13に、ユーザーが自分で止めて解消した）。
- UserPermission.isPurchasingStaff（is_purchasing_staff）。requirePurchasingAccess() と hasPurchasingAccess()（src/lib/permissions.ts）で判定する。システム管理者は常に可。
- サービスごとの画面権限（xxxView / xxxEdit）とは別の「担当区分」。品質管理担当が必要になったら、同じ形で足す。経理担当は、2026-10-31に足した（isAccountingStaff。下の追記を参照）。
- ユーザーマスタ画面の権限設定に、「担当区分」のグループがある。新規登録API（users/route.ts）には含めない（既存の ssss の担当区分と同様、登録後の編集で設定する）。
- サイドバーのメニューは全員に表示し、権限のない人が開くと、画面内に「購買担当者のみ操作できます」と表示する。
- 証憑管理の管理責任者・処理責任者は、担当区分（UserPermission）ではなく、m_voucher_managers で管理する。登録・削除はシステム管理者のみ。システム管理者でも、未登録なら、訂正・削除依頼の承認・実施はできない（規程の手順を迂回させないため）。
- 経理担当（UserPermission.isAccountingStaff、is_accounting_staff。2026-10-31追加）：hasAccountingAccess()（src/lib/permissions.ts）で判定する。システム管理者は常に可。経理精算では、経理担当とシステム管理者が、下書き以外の全伝票を見られる（getAccountingViewer の canViewAll）。規定等と出張区域のマスタは、経理担当とシステム管理者が管理できる（getRegulationViewer、lib/eapp-regulations.ts）。ユーザーマスタ画面の「担当区分」に「経理担当」のチェックがある。新規登録API（users/route.ts）には含めない（登録後の編集で設定する）。
- システム管理者だけにしたいAPIは、requireAdmin()（src/lib/permissions.ts）を、関数の先頭で呼ぶ（未ログインは401、システム管理者以外は403）。

