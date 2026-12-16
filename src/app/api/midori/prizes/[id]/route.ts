import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireMidoriOrganizer, parsePrizeInput } from "@/lib/midori"
import { isMidoriKey } from "@/lib/midori-storage"
import { createAuditLog } from "@/lib/audit"

const snapshot = (p: { prize_no: number; name: string; model_no: string | null; description: string | null; url: string | null; price: number | null; image_key: string | null }) => ({
  prize_no: p.prize_no, name: p.name, model_no: p.model_no, description: p.description,
  url: p.url, price: p.price, image_key: p.image_key,
})

// みどり会：景品を編集する（幹事）
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, denied } = await requireMidoriOrganizer()
  if (denied) return denied
  const { id } = await params

  const before = await prisma.midoriPrize.findUnique({ where: { id } })
  if (!before) return NextResponse.json({ error: "景品が見つかりません" }, { status: 404 })

  const b = await req.json().catch(() => null)
  if (!b) return NextResponse.json({ error: "内容が正しくありません" }, { status: 400 })
  const parsed = parsePrizeInput(b, isMidoriKey)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 })

  try {
    const updated = await prisma.midoriPrize.update({ where: { id }, data: parsed.data })
    await createAuditLog({
      userId: user.id,
      service: "midori",
      action: "UPDATE",
      targetModel: "MidoriPrize",
      targetId: id,
      targetLabel: `${updated.prize_no} ${updated.name}`,
      diff: { before: snapshot(before), after: snapshot(updated) },
    })
    return NextResponse.json({ id })
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") {
      return NextResponse.json({ error: `番号 ${parsed.data.prize_no} は、すでに使われています` }, { status: 409 })
    }
    throw e
  }
}

// みどり会：景品を削除する（幹事）。票が入っている景品は削除できない
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, denied } = await requireMidoriOrganizer()
  if (denied) return denied
  const { id } = await params

  const before = await prisma.midoriPrize.findUnique({ where: { id } })
  if (!before) return NextResponse.json({ error: "景品が見つかりません" }, { status: 404 })

  const inUse = "票が入っている景品は削除できません"
  const votes = await prisma.midoriVote.count({ where: { prize_id: id } })
  if (votes > 0) return NextResponse.json({ error: `${inUse}（${votes}票）` }, { status: 400 })

  try {
    await prisma.midoriPrize.delete({ where: { id } })
  } catch (e) {
    // 確認と削除のあいだに票が入った（外部キーの制約で止まる）
    if ((e as { code?: string }).code === "P2003") return NextResponse.json({ error: inUse }, { status: 400 })
    throw e
  }
  await createAuditLog({
    userId: user.id,
    service: "midori",
    action: "DELETE",
    targetModel: "MidoriPrize",
    targetId: id,
    targetLabel: `${before.prize_no} ${before.name}`,
    diff: snapshot(before),
  })
  return NextResponse.json({ ok: true })
}
