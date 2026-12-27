import { NextResponse } from "next/server"
import { requireMidoriOrganizer, getCurrentEvent, loadMidoriReport } from "@/lib/midori"
import { sampleMidoriReport, type MidoriReport } from "@/lib/midori-report"

// みどり会：集計（幹事）。景品詳細（価格を含む）・投票明細・景品別・未エントリー。今の年度を読むだけ。
// ?sample=1 のときは、権限の確認のあと、ダミーのデータを返す（みどり会のテーブルは読まない）
export async function GET(req: Request) {
  const { denied } = await requireMidoriOrganizer()
  if (denied) return denied

  if (new URL(req.url).searchParams.get("sample") === "1") {
    return NextResponse.json(sampleMidoriReport())
  }

  const event = await getCurrentEvent()
  if (!event) {
    return NextResponse.json({ sample: false, event: null, prizes: [], voters: [], entry_count: 0, not_entered: [] } satisfies MidoriReport)
  }
  return NextResponse.json(await loadMidoriReport(event))
}
