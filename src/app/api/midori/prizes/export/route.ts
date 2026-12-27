import { prisma } from "@/lib/prisma"
import { requireMidoriOrganizer, getCurrentEvent, PRIZE_SHEET, PRIZE_COLS } from "@/lib/midori"
import { buildXlsxWorkbook } from "@/lib/xlsx-io"

// みどり会：今の年度の景品を、Excelに書き出す（幹事）。画像は含めない
export async function GET() {
  const { denied } = await requireMidoriOrganizer()
  if (denied) return denied

  const event = await getCurrentEvent()
  if (!event) return new Response(JSON.stringify({ error: "先に年度の設定を登録してください" }), { status: 400 })

  const prizes = await prisma.midoriPrize.findMany({ where: { event_id: event.id }, orderBy: { prize_no: "asc" } })

  const headers = [PRIZE_COLS.prize_no, PRIZE_COLS.name, PRIZE_COLS.model_no, PRIZE_COLS.description, PRIZE_COLS.url, PRIZE_COLS.price]
  const rows = prizes.map((p) => [
    p.prize_no, p.name, p.model_no ?? "", p.description ?? "", p.url ?? "", p.price ?? "",
  ])

  const buf = buildXlsxWorkbook([{ name: PRIZE_SHEET, headers, rows }])

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      // filename は ASCII のみ
      "Content-Disposition": `attachment; filename="midori_prizes_${event.year}.xlsx"`,
    },
  })
}
