import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"

export async function GET() {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  // 日本語の五十音順は、ICU照合順序の生SQLでIDを並べ、その順に並べ替える（フリガナが空の担当者は末尾）
  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM dev_company_contacts ORDER BY NULLIF(name_kana, '') COLLATE "und-x-icu" ASC NULLS LAST, name COLLATE "und-x-icu" ASC`
  )
  const found = await prisma.devCompanyContact.findMany({
    include: { company: { select: { id: true, name: true } } },
  })
  const byId = new Map(found.map((c) => [c.id, c]))
  const contacts = rows.map((r) => byId.get(r.id)).filter((c): c is NonNullable<typeof c> => c !== undefined)
  return NextResponse.json(contacts)
}
