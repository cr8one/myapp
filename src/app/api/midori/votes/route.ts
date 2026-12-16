import { NextResponse } from "next/server"
import { requireMidoriView, getCurrentEvent, replaceVotes } from "@/lib/midori"

// みどり会：自分の票を、送られた配分で丸ごと置き換える。
// body: { prize_ids: string[] }（同じ景品IDの重複は可。空配列で全部取り消し）
export async function PUT(req: Request) {
  const { user, denied } = await requireMidoriView()
  if (denied) return denied

  const event = await getCurrentEvent()
  if (!event) return NextResponse.json({ error: "今年の投票は、まだ設定されていません" }, { status: 404 })

  const body = await req.json().catch(() => null)
  const result = await replaceVotes(event, user, body?.prize_ids)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ ok: true, my_votes: result.prize_ids })
}
