import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"
import { DEV_PROJECT_LABELS, logDevCreate, logDevUpdate } from "@/lib/dev-history"
import { readXlsxWorkbook } from "@/lib/xlsx-io"

export const maxDuration = 60 // 秒

type Row = Record<string, unknown>

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === "" ? null : s
}
function has(row: Row, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(row, key)
}
function toInt(v: unknown): number | null {
  const s = str(v)
  if (s === null) return null
  const n = Number(s.replace(/,/g, ""))
  if (!Number.isInteger(n)) throw new Error(`金額は整数で入力してください（${s}）`)
  return n
}
function toDate(v: unknown): Date | null {
  if (v instanceof Date) {
    if (isNaN(v.getTime())) throw new Error("日付が正しくありません")
    return v
  }
  const s = str(v)
  if (s === null) return null
  const d = new Date(s)
  if (isNaN(d.getTime())) throw new Error(`日付が正しくありません（${s}）`)
  return d
}
function errMsg(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e)
  const lines = m.split("\n").map((s) => s.trim()).filter(Boolean)
  return lines[lines.length - 1] ?? m
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  try {
    const formData = await req.formData()
    const file = formData.get("file") as File | null
    if (!file) return NextResponse.json({ error: "ファイルがありません" }, { status: 400 })
    const offset = Math.max(0, Number(formData.get("offset")) || 0)
    const limit = Math.min(100, Math.max(1, Number(formData.get("limit")) || 50))

    const sheets = readXlsxWorkbook(Buffer.from(await file.arrayBuffer()))
    const projectRows = sheets["Projects"]
    if (!projectRows) return NextResponse.json({ error: "Projectsシートが見つかりません" }, { status: 400 })
    const companyRows = sheets["ProjectCompanies"] ?? []
    const assigneeRows = sheets["ProjectAssignees"] ?? []
    const fileRows = sheets["ProjectFiles"] ?? []
    const total = projectRows.length
    if (total === 0) return NextResponse.json({ error: "データがありません" }, { status: 400 })

    const results = { created: 0, updated: 0, errors: [] as string[] }
    const chunk = projectRows.slice(offset, offset + limit)
    const userId = session.user?.id
    const include = { primaryCompany: { select: { name: true } } }

    // 案件のキー（Excelのid、または案件名）→ 実際の案件ID
    const idByKey = new Map<string, string>()

    for (let i = 0; i < chunk.length; i++) {
      const row = chunk[i]
      const label = `Projects ${offset + i + 2}行目`
      const title = str(row["title"])
      if (!title) { results.errors.push(`${label}: 案件名がありません`); continue }
      const sheetId = str(row["id"])
      try {
        const before = sheetId ? await prisma.devProject.findUnique({ where: { id: sheetId }, include }) : null
        if (before) {
          const project = await prisma.devProject.update({
            where: { id: before.id },
            data: {
              title,
              ...(has(row, "status") ? { status: str(row["status"]) ?? "商談中" } : {}),
              ...(has(row, "description") ? { description: str(row["description"]) } : {}),
              ...(has(row, "expectedOrderDate") ? { expectedOrderDate: toDate(row["expectedOrderDate"]) } : {}),
              ...(has(row, "notes") ? { notes: str(row["notes"]) } : {}),
              ...(has(row, "primaryCompanyId") ? { primaryCompanyId: str(row["primaryCompanyId"]) } : {}),
              ...(has(row, "estimatedAmount") ? { estimatedAmount: toInt(row["estimatedAmount"]) } : {}),
              ...(has(row, "orderedAmount") ? { orderedAmount: toInt(row["orderedAmount"]) } : {}),
            },
          })
          const after = await prisma.devProject.findUnique({ where: { id: project.id }, include })
          if (after) {
            await logDevUpdate({
              userId, targetModel: "DevProject", targetId: project.id, targetLabel: project.title,
              before: { ...before, primaryCompanyName: before.primaryCompany?.name ?? null },
              after: { ...after, primaryCompanyName: after.primaryCompany?.name ?? null },
              labels: DEV_PROJECT_LABELS, classification: "インポート（編集）",
            })
          }
          results.updated++
          idByKey.set(`id:${sheetId}`, project.id)
        } else {
          const project = await prisma.devProject.create({
            data: {
              ...(sheetId ? { id: sheetId } : {}),
              title,
              status: str(row["status"]) ?? "商談中",
              description: str(row["description"]),
              expectedOrderDate: toDate(row["expectedOrderDate"]),
              notes: str(row["notes"]),
              primaryCompanyId: str(row["primaryCompanyId"]),
              estimatedAmount: toInt(row["estimatedAmount"]),
              orderedAmount: toInt(row["orderedAmount"]),
            },
          })
          await logDevCreate({
            userId, targetModel: "DevProject", targetId: project.id, targetLabel: project.title,
            classification: "インポート（新規）",
          })
          results.created++
          idByKey.set(sheetId ? `id:${sheetId}` : `title:${title}`, project.id)
        }
      } catch (e) {
        results.errors.push(`${label}（${title}）: ${errMsg(e)}`)
      }
    }

    // 子シートの行を、この範囲の案件に結びつける
    const resolve = (r: Row): string | undefined => {
      const pid = str(r["projectId"])
      const ptitle = str(r["projectTitle"])
      if (pid) return idByKey.get(`id:${pid}`)
      if (ptitle) return idByKey.get(`title:${ptitle}`)
      return undefined
    }

    // 案件に関わる会社：追加のみ（組み合わせで上書きするので重複しない）
    for (const r of companyRows) {
      const projectId = resolve(r)
      if (!projectId) continue
      const who = str(r["projectTitle"]) ?? str(r["projectId"]) ?? ""
      const companyId = str(r["companyId"])
      if (!companyId) continue
      try {
        await prisma.devProjectCompany.upsert({
          where: { projectId_companyId: { projectId, companyId } },
          update: {},
          create: { projectId, companyId },
        })
      } catch (e) {
        results.errors.push(`ProjectCompanies（${who}）: ${errMsg(e)}`)
      }
    }

    // 案件の担当者：追加のみ
    for (const r of assigneeRows) {
      const projectId = resolve(r)
      if (!projectId) continue
      const who = str(r["projectTitle"]) ?? str(r["projectId"]) ?? ""
      const assigneeUserId = str(r["userId"])
      if (!assigneeUserId) continue
      try {
        await prisma.devProjectAssignee.upsert({
          where: { projectId_userId: { projectId, userId: assigneeUserId } },
          update: {},
          create: { projectId, userId: assigneeUserId },
        })
      } catch (e) {
        results.errors.push(`ProjectAssignees（${who}）: ${errMsg(e)}`)
      }
    }

    // 案件のファイル情報：IDがあれば更新、なければ新規
    for (const r of fileRows) {
      const projectId = resolve(r)
      if (!projectId) continue
      const who = str(r["projectTitle"]) ?? str(r["projectId"]) ?? ""
      const fileKey = str(r["fileKey"])
      const fileName = str(r["fileName"])
      if (!fileKey || !fileName) { results.errors.push(`ProjectFiles（${who}）: ファイル名または保存場所がありません`); continue }
      const fileId = str(r["id"])
      try {
        const existing = fileId ? await prisma.devProjectFile.findUnique({ where: { id: fileId } }) : null
        if (existing && existing.projectId !== projectId) {
          results.errors.push(`ProjectFiles（${who} / ${fileName}）: ファイルIDが別の案件のものです`)
          continue
        }
        const fields = {
          fileName,
          fileKey,
          fileSize: toInt(r["fileSize"]) ?? 0,
          mimeType: str(r["mimeType"]) ?? "application/octet-stream",
          comment: str(r["comment"]),
        }
        if (existing) {
          await prisma.devProjectFile.update({ where: { id: existing.id }, data: fields })
        } else {
          await prisma.devProjectFile.create({ data: { ...(fileId ? { id: fileId } : {}), projectId, ...fields } })
        }
      } catch (e) {
        results.errors.push(`ProjectFiles（${who} / ${fileName}）: ${errMsg(e)}`)
      }
    }

    // 最初の1回だけ：対応する案件がない行を数えて知らせる
    if (offset === 0) {
      const allIds = new Set(projectRows.map((r) => str(r["id"])).filter((v): v is string => !!v))
      const idlessTitles = new Set(projectRows.filter((r) => !str(r["id"])).map((r) => str(r["title"])).filter((v): v is string => !!v))
      const isOrphan = (r: Row) => {
        const pid = str(r["projectId"])
        const ptitle = str(r["projectTitle"])
        if (pid) return !allIds.has(pid)
        if (ptitle) return !idlessTitles.has(ptitle)
        return true
      }
      const sheetsToCheck: [string, Row[]][] = [
        ["ProjectCompanies", companyRows], ["ProjectAssignees", assigneeRows], ["ProjectFiles", fileRows],
      ]
      for (const [sheetName, rows] of sheetsToCheck) {
        const n = rows.filter(isOrphan).length
        if (n > 0) results.errors.push(`${sheetName}: 対応する案件がない行が${n}件あります（取り込まれません）`)
      }
    }

    const nextOffset = offset + chunk.length
    return NextResponse.json({ ...results, total, nextOffset, done: nextOffset >= total })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: "インポートに失敗しました" }, { status: 500 })
  }
}
