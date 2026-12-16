import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireMidoriOrganizer, getCurrentEvent, parsePrizeInput } from "@/lib/midori"
import { isMidoriKey, signedPrizeImageUrl } from "@/lib/midori-storage"
import { createAuditLog } from "@/lib/audit"

// みどり会：今の年度の景品の一覧（幹事。価格・票数を含む）
export async function GET() {
  const { denied } = await requireMidoriOrganizer()
  if (denied) return denied

  const event = await getCurrentEvent()
  if (!event) return NextResponse.json({ event_id: null, prizes: [] })

  const [prizes, counts] = await Promise.all([
    prisma.midoriPrize.findMany({ where: { event_id: event.id }, orderBy: { prize_no: "asc" } }),
    prisma.midoriVote.groupBy({ by: ["prize_id"], where: { event_id: event.id }, _count: { _all: true } }),
  ])
  const countMap = new Map(counts.map((c) => [c.prize_id, c._count._all]))
  const rows = await Promise.all(
    prizes.map(async (p) => ({
      id: p.id,
      prize_no: p.prize_no,
      name: p.name,
      model_no: p.model_no,
      description: p.description,
      url: p.url,
      price: p.price,
      image_key: p.image_key,
      image_url: await signedPrizeImageUrl(p.image_key),
      vote_count: countMap.get(p.id) ?? 0,
    })),
  )
  return NextResponse.json({ event_id: event.id, prizes: rows })
}

// みどり会：景品を登録する（幹事）。今の年度に登録する
export async function POST(req: Request) {
  const { user, denied } = await requireMidoriOrganizer()
  if (denied) return denied

  const event = await getCurrentEvent()
  if (!event) return NextResponse.json({ error: "先に年度の設定を登録してください" }, { status: 400 })

  const b = await req.json().catch(() => null)
  if (!b) return NextResponse.json({ error: "内容が正しくありません" }, { status: 400 })
  const parsed = parsePrizeInput(b, isMidoriKey)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  try {
    const created = await prisma.midoriPrize.create({ data: { event_id: event.id, ...parsed.data } })
    await createAuditLog({
      userId: user.id,
      service: "midori",
      action: "CREATE",
      targetModel: "MidoriPrize",
      targetId: created.id,
      targetLabel: `${created.prize_no} ${created.name}`,
      diff: parsed.data,
    })
    return NextResponse.json({ id: created.id })
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: `番号 ${parsed.data.prize_no} は、すでに使われています` }, { status: 409 })
    }
    throw e
  }
}
