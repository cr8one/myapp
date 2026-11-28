import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { buildXlsxWorkbook } from "@/lib/xlsx-io"

export async function GET() {
  const session = await auth()
  if (!session) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 })

  const companies = await prisma.devCompany.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      contacts: { orderBy: { createdAt: "asc" } },
      types: { include: { typeMaster: { select: { name: true } } } },
      targetYears: { include: { targetYear: { select: { name: true } } } },
    },
  })

  const companyHeader = ["id", "name", "nameKana", "industry", "status", "postalCode", "address", "phone", "url", "notes"]
  const companyRows = companies.map((c) => [
    c.id, c.name, c.nameKana, c.industry, c.status, c.postalCode, c.address, c.phone, c.url, c.notes,
  ])

  const contactHeader = ["id", "companyId", "companyName", "name", "nameKana", "email", "phone", "department", "position", "isPrimary", "notes"]
  const contactRows = companies.flatMap((c) =>
    c.contacts.map((ct) => [
      ct.id, c.id, c.name, ct.name, ct.nameKana, ct.email, ct.phone, ct.department, ct.position, ct.isPrimary ? 1 : 0, ct.notes,
    ])
  )

  const typeHeader = ["companyId", "companyName", "typeMasterName"]
  const typeRows = companies.flatMap((c) => c.types.map((t) => [c.id, c.name, t.typeMaster.name]))

  const yearHeader = ["companyId", "companyName", "targetYearName"]
  const yearRows = companies.flatMap((c) => c.targetYears.map((t) => [c.id, c.name, t.targetYear.name]))

  const buf = buildXlsxWorkbook([
    { name: "Companies", headers: companyHeader, rows: companyRows },
    { name: "CompanyContacts", headers: contactHeader, rows: contactRows },
    { name: "CompanyTypes", headers: typeHeader, rows: typeRows },
    { name: "CompanyTargetYears", headers: yearHeader, rows: yearRows },
  ])

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="companies_${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  })
}
