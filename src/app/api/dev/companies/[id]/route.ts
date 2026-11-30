import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"
import { DEV_COMPANY_LABELS, logDevUpdate, logDevDelete } from "@/lib/dev-history"

type ContactInput = {
  id?: string
  name: string
  nameKana?: string | null
  email?: string | null
  phone?: string | null
  department?: string | null
  position?: string | null
  isPrimary?: boolean
  notes?: string | null
  createdAt?: string
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const company = await prisma.devCompany.findUnique({
    where: { id },
    include: {
      contacts: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
      types: { include: { typeMaster: { select: { id: true, name: true } } } },
      targetYears: { include: { targetYear: { select: { id: true, name: true } } } },
      primaryProjects: { select: { id: true, title: true, status: true } },
    },
  })
  if (!company) return NextResponse.json({ error: "Not found" }, { status: 404 })
  return NextResponse.json(company)
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { name, nameKana, industry, status, postalCode, address, phone, url, notes, contacts, typeIds, targetYearIds } = await req.json()

  const session = await auth()
  const before = await prisma.devCompany.findUnique({ where: { id } })

  // 担当者は、必要な項目だけを取り出して作り直す（画面から届く companyId や更新日時は使わない）
  const contactData = Array.isArray(contacts)
    ? (contacts as ContactInput[]).filter((c) => c.name).map((c) => ({
        ...(c.id ? { id: c.id } : {}),
        ...(c.createdAt ? { createdAt: new Date(c.createdAt) } : {}),
        name: c.name,
        nameKana: c.nameKana,
        email: c.email,
        phone: c.phone,
        department: c.department,
        position: c.position,
        isPrimary: !!c.isPrimary,
        notes: c.notes,
      }))
    : null

  // 削除・更新・作成は1つのトランザクション。失敗したときは、すべて元に戻る
  const company = await prisma.$transaction(async (tx) => {
    // 担当者・種別・年度は、画面から送られてきたものだけを入れ替える（送られなければ今のまま残す）
    if (contactData) await tx.devCompanyContact.deleteMany({ where: { companyId: id } })
    if (Array.isArray(typeIds)) await tx.devCompanyType.deleteMany({ where: { companyId: id } })
    if (Array.isArray(targetYearIds)) await tx.devCompanyTargetYear.deleteMany({ where: { companyId: id } })

    return tx.devCompany.update({
      where: { id },
      data: {
        name, nameKana, industry, status, postalCode, address, phone, url, notes,
        contacts: contactData && contactData.length > 0
          ? { create: contactData }
          : undefined,
        types: Array.isArray(typeIds) && typeIds.length > 0
          ? { create: typeIds.map((tid: string) => ({ typeMasterId: tid })) }
          : undefined,
        targetYears: Array.isArray(targetYearIds) && targetYearIds.length > 0
          ? { create: targetYearIds.map((yid: string) => ({ targetYearId: yid })) }
          : undefined,
      },
      include: {
        contacts: true,
        types: { include: { typeMaster: true } },
        targetYears: { include: { targetYear: true } },
      },
    })
  })

  if (before) {
    await logDevUpdate({
      userId: session?.user?.id, targetModel: "DevCompany", targetId: id, targetLabel: company.name,
      before, after: company, labels: DEV_COMPANY_LABELS,
    })
  }
  return NextResponse.json(company)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const session = await auth()
  const before = await prisma.devCompany.findUnique({ where: { id }, select: { name: true } })
  await prisma.devCompany.delete({ where: { id } })
  if (before) {
    await logDevDelete({ userId: session?.user?.id, targetModel: "DevCompany", targetId: id, targetLabel: before.name })
  }
  return NextResponse.json({ ok: true })
}
