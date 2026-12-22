import { requireMidoriOrganizer, getCurrentEvent, loadMidoriReport } from "@/lib/midori"
import { sampleMidoriReport, reportSheets } from "@/lib/midori-report"
import { buildXlsxWorkbook } from "@/lib/xlsx-io"

// みどり会：集計を、Excel（4シート：景品詳細・投票明細・景品別・未エントリー）に書き出す（幹事）。読むだけ。
// ?sample=1 のときは、ダミーのデータで作る（みどり会のテーブルは読まない）
export async function GET(req: Request) {
  const { denied } = await requireMidoriOrganizer()
  if (denied) return denied

  let report
  if (new URL(req.url).searchParams.get("sample") === "1") {
    report = sampleMidoriReport()
  } else {
    const event = await getCurrentEvent()
    if (!event) return new Response(JSON.stringify({ error: "先に年度の設定を登録してください" }), { status: 400 })
    report = await loadMidoriReport(event)
  }

  const buf = buildXlsxWorkbook(reportSheets(report))

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      // filename は ASCII のみ
      "Content-Disposition": `attachment; filename="midori_report_${report.event?.year ?? ""}.xlsx"`,
    },
  })
}
