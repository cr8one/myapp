import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireMidoriOrganizer, getCurrentEvent } from "@/lib/midori"
import { jstInputToDate, toJstInput } from "@/lib/midori-shared"
import { createAuditLog } from "@/lib/audit"

const toResponse = (e: { id: string; year: number; title: string; vote_start_at: Date; vote_end_at: Date; votes_per_user: number; next_lottery_no: number }) => ({
  id: e.id,
  year: e.year,
  title: e.title,
  vote_start_at: e.vote_start_at.toISOString(),
  vote_end_at: e.vote_end_at.toISOString(),
  vote_start_input: toJstInput(e.vote_start_at), // 入力欄（JST）用
  vote_end_input: toJstInput(e.vote_end_at),
  votes_per_user: e.votes_per_user,
  next_lottery_no: e.next_lottery_no,
})

// みどり会：今の年度の設定（幹事）。未登録なら event: null
export async function GET() {
  const { denied } = await requireMidoriOrganizer()
  if (denied) return denied
  const event = await getCurrentEvent()
  return NextResponse.json({ event: event ? toResponse(event) : null })
}

// みどり会：年度の設定を登録・更新する（幹事）。年度（year）で特定する。
// body: { year, title, vote_start_at, vote_end_at（JSTの "yyyy-mm-ddTHH:mm"）, votes_per_user }
export async function PUT(req: Request) {
  const { user, denied } = await requireMidoriOrganizer()
  if (denied) return denied

  const b = await req.json().catch(() => null)
  if (!b) return NextResponse.json({ error: "内容が正しくありません" }, { status: 400 })

  const year = Number(b.year)
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return NextResponse.json({ error: "年度は西暦4桁で入力してください" }, { status: 400 })
  const title = typeof b.title === "string" ? b.title.trim() : ""
  if (!title) return NextResponse.json({ error: "名称を入力してください" }, { status: 400 })
  const start = jstInputToDate(b.vote_start_at)
  const end = jstInputToDate(b.vote_end_at)
  if (!start || !end) return NextResponse.json({ error: "投票期間の日時を入力してください" }, { status: 400 })
  if (start.getTime() >= end.getTime()) return NextResponse.json({ error: "締切は開始より後にしてください" }, { status: 400 })
  const votesPerUser = Number(b.votes_per_user)
  if (!Number.isInteger(votesPerUser) || votesPerUser < 1 || votesPerUser > 10) return NextResponse.json({ error: "1人の票数は1〜10で入力してください" }, { status: 400 })

  const before = await prisma.midoriEvent.findUnique({ where: { year } })
  if (before && votesPerUser < before.votes_per_user) {
    // すでに入っている票（slot）より少なくはできない
    const over = await prisma.midoriVote.count({ where: { event_id: before.id, slot: { gt: votesPerUser } } })
    if (over > 0) return NextResponse.json({ error: `${votesPerUser}票より多く投票した人がいるため、票数を減らせません` }, { status: 400 })
  }

  const data = { title, vote_start_at: start, vote_end_at: end, votes_per_user: votesPerUser }
  const saved = before
    ? await prisma.midoriEvent.update({ where: { id: before.id }, data })
    : await prisma.midoriEvent.create({ data: { year, ...data } })

  await createAuditLog({
    userId: user.id,
    service: "midori",
    action: before ? "UPDATE" : "CREATE",
    targetModel: "MidoriEvent",
    targetId: saved.id,
    targetLabel: `${saved.year} ${saved.title}`,
    diff: before
      ? { before: toResponse(before), after: toResponse(saved) }
      : toResponse(saved),
  })

  return NextResponse.json({ event: toResponse(saved) })
}
