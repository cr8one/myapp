import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"
import { logDevCreate } from "@/lib/dev-history"

export async function GET() {
  // 日本語の五十音順は、ICU照合順序の生SQLでIDを並べ、その順に並べ替える（フリガナが空の会社は末尾）
  const rows = await prisma.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM dev_companies ORDER BY NULLIF("nameKana", '') COLLATE "und-x-icu" ASC NULLS LAST, name COLLATE "und-x-icu" ASC`
  )
  const found = await prisma.devCompany.findMany({
    include: {
      contacts: true,  // 全担当者取得（検索・主担当表示のため）
      types: { include: { typeMaster: true } },
      targetYears: { include: { targetYear: true } },
    },
  })
  const byId = new Map(found.map((c) => [c.id, c]))
  const companies = rows.map((r) => byId.get(r.id)).filter((c): c is NonNullable<typeof c> => c !== undefined)
  return NextResponse.json(companies)
}

export async function POST(req: Request) {
  const { name, nameKana, industry, status, postalCode, address, phone, url, notes, contacts, typeIds, targetYearIds } = await req.json()
  if (!name) return NextResponse.json({ error: "会社名は必須です" }, { status: 400 })
  const company = await prisma.devCompany.create({
    data: {
      name, nameKana, industry,
      status: status ?? "登録のみ",
      postalCode, address, phone, url, notes,
      contacts: contacts?.length
        ? { create: contacts }
        : undefined,
      types: typeIds?.length
        ? { create: typeIds.map((id: string) => ({ typeMasterId: id })) }
        : undefined,
      targetYears: targetYearIds?.length
        ? { create: targetYearIds.map((yid: string) => ({ targetYearId: yid })) }
        : undefined,
    },
    include: {
      contacts: true,
      types: { include: { typeMaster: true } },
      targetYears: { include: { targetYear: true } },
    },
  })
  const session = await auth()
  await logDevCreate({ userId: session?.user?.id, targetModel: "DevCompany", targetId: company.id, targetLabel: company.name })
  return NextResponse.json(company)
}
