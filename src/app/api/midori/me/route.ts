import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireMidoriView, getCurrentEvent } from "@/lib/midori"
import { periodOf } from "@/lib/midori-shared"

// みどり会：ログイン中の人の立場、今の年度、期間、自分のくじ番号
export async function GET() {
  const { user, denied } = await requireMidoriView()
  if (denied) return denied

  const event = await getCurrentEvent()
  const entry = event
    ? await prisma.midoriEntry.findUnique({
        where: { event_id_user_id: { event_id: event.id, user_id: user.id } },
        select: { lottery_no: true, created_at: true },
      })
    : null

  return NextResponse.json({
    id: user.id,
    name: user.name,
    is_member: user.isMember,
    is_organizer: user.isOrganizer,
    server_time: new Date().toISOString(),
    event: event
      ? {
          id: event.id,
          year: event.year,
          title: event.title,
          vote_start_at: event.vote_start_at.toISOString(),
          vote_end_at: event.vote_end_at.toISOString(),
          votes_per_user: event.votes_per_user,
        }
      : null,
    period: event ? periodOf(event.vote_start_at, event.vote_end_at) : null,
    entry: entry ? { lottery_no: entry.lottery_no, created_at: entry.created_at.toISOString() } : null,
  })
}
