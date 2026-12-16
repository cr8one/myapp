import { NextResponse } from "next/server"
import { requireMidoriView, getCurrentEvent, createEntry } from "@/lib/midori"

// みどり会：エントリー（くじ番号の発行）。会員で、投票期間の中だけ。取り消しはない。
// すでにエントリー済みなら、同じ番号を返す（created: false）
export async function POST() {
  const { user, denied } = await requireMidoriView()
  if (denied) return denied

  const event = await getCurrentEvent()
  if (!event) return NextResponse.json({ error: "今年の投票は、まだ設定されていません" }, { status: 404 })

  const result = await createEntry(event, user)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ lottery_no: result.lottery_no, created: result.created })
}
