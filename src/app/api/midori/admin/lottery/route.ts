import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireMidoriOrganizer, getCurrentEvent } from "@/lib/midori"
import { sampleLotteryData, type LotteryData, type LotteryTicket } from "@/lib/midori-lottery"

// みどり会：くじ印刷のデータ（幹事）。今の年度の景品ごとに、投票1件につき1枚のくじ。価格は含めない。
// 読むだけ。?sample=1 のときは、権限の確認のあと、ダミーのデータを返す（みどり会のテーブルは読まない）
export async function GET(req: Request) {
  const { denied } = await requireMidoriOrganizer()
  if (denied) return denied

  if (new URL(req.url).searchParams.get("sample") === "1") {
    return NextResponse.json(sampleLotteryData())
  }

  const event = await getCurrentEvent()
  if (!event) return NextResponse.json({ sample: false, event: null, prizes: [] } satisfies LotteryData)

  const [prizes, votes, entries] = await Promise.all([
    prisma.midoriPrize.findMany({
      where: { event_id: event.id },
      orderBy: { prize_no: "asc" },
      select: { id: true, prize_no: true, name: true },
    }),
    prisma.midoriVote.findMany({
      where: { event_id: event.id },
      select: { prize_id: true, user_id: true, slot: true, user: { select: { name: true, email: true } } },
    }),
    prisma.midoriEntry.findMany({
      where: { event_id: event.id },
      select: { user_id: true, lottery_no: true },
    }),
  ])
  const lotteryMap = new Map(entries.map((e) => [e.user_id, e.lottery_no]))

  const byPrize = new Map<string, (LotteryTicket & { slot: number })[]>()
  for (const v of votes) {
    const list = byPrize.get(v.prize_id) ?? []
    list.push({ lottery_no: lotteryMap.get(v.user_id) ?? null, name: v.user.name ?? v.user.email, slot: v.slot })
    byPrize.set(v.prize_id, list)
  }

  const data: LotteryData = {
    sample: false,
    event: { year: event.year, title: event.title },
    prizes: prizes.map((p) => {
      const list = byPrize.get(p.id) ?? []
      // くじ番号順（同じ人の中は slot 順）。くじ番号のない票は最後
      list.sort((a, b) => {
        if (a.lottery_no !== b.lottery_no) {
          if (a.lottery_no === null) return 1
          if (b.lottery_no === null) return -1
          return a.lottery_no - b.lottery_no
        }
        return a.slot - b.slot
      })
      return {
        prize_no: p.prize_no,
        name: p.name,
        vote_total: list.length,
        tickets: list.map(({ lottery_no, name }) => ({ lottery_no, name })),
      }
    }),
  }
  return NextResponse.json(data)
}
