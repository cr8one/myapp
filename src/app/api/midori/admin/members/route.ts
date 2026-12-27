import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireMidoriOrganizer, getCurrentEvent } from "@/lib/midori"

// みどり会：会員の一覧（幹事）。くじ番号・エントリー日時・票数つき。
// 会員フラグの人に加え、エントリー後にフラグを外された人も載せる（番号の出た人を落とさない）。
// 並び：エントリー済みはくじ番号の順、まだの人はそのあとに、ふりがなの順
export async function GET() {
  const { denied } = await requireMidoriOrganizer()
  if (denied) return denied

  const event = await getCurrentEvent()
  const eventId = event?.id ?? ""

  const users = await prisma.user.findMany({
    where: event
      ? { OR: [{ midoriMember: true }, { midoriEntries: { some: { event_id: eventId } } }] }
      : { midoriMember: true },
    select: {
      id: true, name: true, email: true, furiganaLastName: true, furiganaFirstName: true, midoriMember: true,
      departments: { select: { is_primary: true, department: { select: { name: true } } } },
      midoriEntries: { where: { event_id: eventId }, select: { lottery_no: true, created_at: true } },
    },
  })

  const counts = event
    ? await prisma.midoriVote.groupBy({ by: ["user_id"], where: { event_id: event.id }, _count: { _all: true } })
    : []
  const countMap = new Map(counts.map((c) => [c.user_id, c._count._all]))

  const rows = users.map((u) => {
    const entry = u.midoriEntries[0] ?? null
    const dept = u.departments.find((d) => d.is_primary) ?? u.departments[0]
    return {
      id: u.id,
      name: u.name ?? u.email,
      furigana: [u.furiganaLastName, u.furiganaFirstName].filter(Boolean).join(" "),
      department: dept?.department.name ?? null,
      is_member: u.midoriMember,
      lottery_no: entry?.lottery_no ?? null,
      entry_at: entry?.created_at.toISOString() ?? null,
      vote_count: countMap.get(u.id) ?? 0,
    }
  })
  rows.sort((a, b) => {
    if (a.lottery_no !== null && b.lottery_no !== null) return a.lottery_no - b.lottery_no
    if (a.lottery_no !== null) return -1
    if (b.lottery_no !== null) return 1
    return (a.furigana || a.name).localeCompare(b.furigana || b.name, "ja")
  })

  const memberCount = rows.filter((r) => r.is_member).length
  return NextResponse.json({
    event: event ? { id: event.id, year: event.year, title: event.title, votes_per_user: event.votes_per_user } : null,
    members: rows,
    stats: {
      member_count: memberCount,
      entry_count: rows.filter((r) => r.lottery_no !== null).length,
      voted_member_count: rows.filter((r) => r.is_member && r.vote_count > 0).length,
      total_votes: counts.reduce((sum, c) => sum + c._count._all, 0),
    },
  })
}
