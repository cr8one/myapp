import { auth } from "@/auth"
import { prisma } from "@/lib/prisma"
import { buildXlsxWorkbook } from "@/lib/xlsx-io"

export async function GET() {
  const session = await auth()
  if (!session) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401 })

  const projects = await prisma.devProject.findMany({
    orderBy: { createdAt: "asc" },
    include: {
      primaryCompany: { select: { name: true } },
      companies: { include: { company: { select: { id: true, name: true } } } },
      assignees: { include: { user: { select: { id: true, name: true } } } },
      files: { orderBy: { createdAt: "asc" } },
    },
  })

  const projectHeader = [
    "id", "title", "status", "description", "expectedOrderDate", "notes",
    "primaryCompanyId", "primaryCompanyName", "estimatedAmount", "orderedAmount",
  ]
  const projectRows = projects.map((p) => [
    p.id, p.title, p.status, p.description,
    p.expectedOrderDate ? p.expectedOrderDate.toISOString().slice(0, 10) : null,
    p.notes, p.primaryCompanyId, p.primaryCompany?.name ?? null,
    p.estimatedAmount, p.orderedAmount,
  ])

  const companyHeader = ["projectId", "projectTitle", "companyId", "companyName"]
  const companyRows = projects.flatMap((p) => p.companies.map((c) => [p.id, p.title, c.company.id, c.company.name]))

  const assigneeHeader = ["projectId", "projectTitle", "userId", "userName"]
  const assigneeRows = projects.flatMap((p) => p.assignees.map((a) => [p.id, p.title, a.user.id, a.user.name]))

  const fileHeader = ["projectId", "projectTitle", "id", "fileName", "fileKey", "fileSize", "mimeType", "comment"]
  const fileRows = projects.flatMap((p) =>
    p.files.map((f) => [p.id, p.title, f.id, f.fileName, f.fileKey, f.fileSize, f.mimeType, f.comment])
  )

  const buf = buildXlsxWorkbook([
    { name: "Projects", headers: projectHeader, rows: projectRows },
    { name: "ProjectCompanies", headers: companyHeader, rows: companyRows },
    { name: "ProjectAssignees", headers: assigneeHeader, rows: assigneeRows },
    { name: "ProjectFiles", headers: fileHeader, rows: fileRows },
  ])

  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="projects_${new Date().toISOString().slice(0, 10)}.xlsx"`,
    },
  })
}
