import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireMidoriView, getCurrentEvent } from "@/lib/midori"
import { periodOf } from "@/lib/midori-shared"
import { signedPrizeImageUrl } from "@/lib/midori-storage"

// みどり会：投票画面のデータ。エントリー済みの会員だけ。価格は返さない。
// 票数は投票の行数から数える。投票率＝1票以上入れた会員 ÷ 会員フラグの人数
export async function GET() {
  const { user, denied } = await requireMidoriView()
  if (denied) return denied
  if (!user.isMember) return NextResponse.json({ error: "みどり会会員のみ利用できます" }, { status: 403 })

  const event = await getCurrentEvent()
  if (!event) return NextResponse.json({ error: "今年の投票は、まだ設定されていません" }, { status: 404 })

  const entry = await prisma.midoriEntry.findUnique({
    where: { event_id_user_id: { event_id: event.id, user_id: user.id } },
    select: { lottery_no: true },
  })
  if (!entry) return NextResponse.json({ error: "先にエントリーしてください" }, { status: 403 })

  const [prizes, counts, myVotes, memberCount, votedMembers, entryCount] = await Promise.all([
    prisma.midoriPrize.findMany({
      where: { event_id: event.id },
      orderBy: { prize_no: "asc" },
      select: { id: true, prize_no: true, name: true, model_no: true, description: true, url: true, image_key: true },
    }),
    prisma.midoriVote.groupBy({ by: ["prize_id"], where: { event_id: event.id }, _count: { _all: true } }),
    prisma.midoriVote.findMany({
      where: { event_id: event.id, user_id: user.id },
      orderBy: { slot: "asc" },
      select: { prize_id: true },
    }),
    prisma.user.count({ where: { midoriMember: true } }),
    prisma.midoriVote.findMany({
      where: { event_id: event.id, user: { midoriMember: true } },
      distinct: ["user_id"],
      select: { user_id: true },
    }),
    prisma.midoriEntry.count({ where: { event_id: event.id } }),
  ])

  const countMap = new Map(counts.map((c) => [c.prize_id, c._count._all]))
  const prizeRows = await Promise.all(
    prizes.map(async (p) => ({
      id: p.id,
      prize_no: p.prize_no,
      name: p.name,
      model_no: p.model_no,
      description: p.description,
      url: p.url,
      image_url: await signedPrizeImageUrl(p.image_key),
      vote_count: countMap.get(p.id) ?? 0,
    })),
  )

  return NextResponse.json({
    server_time: new Date().toISOString(),
    event: {
      id: event.id,
      year: event.year,
      title: event.title,
      vote_start_at: event.vote_start_at.toISOString(),
      vote_end_at: event.vote_end_at.toISOString(),
      votes_per_user: event.votes_per_user,
    },
    period: periodOf(event.vote_start_at, event.vote_end_at),
    lottery_no: entry.lottery_no,
    prizes: prizeRows,
    my_votes: myVotes.map((v) => v.prize_id),
    stats: {
      member_count: memberCount,
      entry_count: entryCount,
      voted_member_count: votedMembers.length,
      total_votes: counts.reduce((sum, c) => sum + c._count._all, 0),
    },
  })
}
