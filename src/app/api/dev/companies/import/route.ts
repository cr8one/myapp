import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/auth"
import { DEV_COMPANY_LABELS, logDevCreate, logDevUpdate } from "@/lib/dev-history"
import { readXlsxWorkbook } from "@/lib/xlsx-io"

export const maxDuration = 60 // 秒

type Row = Record<string, unknown>

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === "" ? null : s
}
function isChecked(v: unknown): boolean {
  return v === 1 || v === "1" || v === true || v === "true"
}
function has(row: Row, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(row, key)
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
    const companyRows = sheets["Companies"]
    if (!companyRows) return NextResponse.json({ error: "Companiesシートが見つかりません" }, { status: 400 })
    const contactRows = sheets["CompanyContacts"] ?? []
    const typeRows = sheets["CompanyTypes"] ?? []
    const yearRows = sheets["CompanyTargetYears"] ?? []
    const total = companyRows.length
    if (total === 0) return NextResponse.json({ error: "データがありません" }, { status: 400 })

    const results = { created: 0, updated: 0, errors: [] as string[] }
    const chunk = companyRows.slice(offset, offset + limit)
    const userId = session.user?.id

    // 会社のキー（Excelのid、または会社名）→ 実際の会社ID
    const idByKey = new Map<string, string>()

    for (let i = 0; i < chunk.length; i++) {
      const row = chunk[i]
      const label = `Companies ${offset + i + 2}行目`
      const name = str(row["name"])
      if (!name) { results.errors.push(`${label}: 会社名がありません`); continue }
      const sheetId = str(row["id"])
      try {
        const before = sheetId ? await prisma.devCompany.findUnique({ where: { id: sheetId } }) : null
        if (before) {
          const company = await prisma.devCompany.update({
            where: { id: before.id },
            data: {
              name,
              ...(has(row, "status") ? { status: str(row["status"]) ?? "登録のみ" } : {}),
              ...(has(row, "nameKana") ? { nameKana: str(row["nameKana"]) } : {}),
              ...(has(row, "industry") ? { industry: str(row["industry"]) } : {}),
              ...(has(row, "postalCode") ? { postalCode: str(row["postalCode"]) } : {}),
              ...(has(row, "address") ? { address: str(row["address"]) } : {}),
              ...(has(row, "phone") ? { phone: str(row["phone"]) } : {}),
              ...(has(row, "url") ? { url: str(row["url"]) } : {}),
              ...(has(row, "notes") ? { notes: str(row["notes"]) } : {}),
            },
          })
          await logDevUpdate({
            userId, targetModel: "DevCompany", targetId: company.id, targetLabel: company.name,
            before, after: company, labels: DEV_COMPANY_LABELS, classification: "インポート（編集）",
          })
          results.updated++
          idByKey.set(`id:${sheetId}`, company.id)
        } else {
          const company = await prisma.devCompany.create({
            data: {
              ...(sheetId ? { id: sheetId } : {}),
              name,
              status: str(row["status"]) ?? "登録のみ",
              nameKana: str(row["nameKana"]),
              industry: str(row["industry"]),
              postalCode: str(row["postalCode"]),
              address: str(row["address"]),
              phone: str(row["phone"]),
              url: str(row["url"]),
              notes: str(row["notes"]),
            },
          })
          await logDevCreate({
            userId, targetModel: "DevCompany", targetId: company.id, targetLabel: company.name,
            classification: "インポート（新規）",
          })
          results.created++
          idByKey.set(sheetId ? `id:${sheetId}` : `name:${name}`, company.id)
        }
      } catch (e) {
        results.errors.push(`${label}（${name}）: ${e}`)
      }
    }

    // 子シートの行を、この範囲の会社に結びつける
    const resolve = (r: Row): string | undefined => {
      const cid = str(r["companyId"])
      const cname = str(r["companyName"])
      if (cid) return idByKey.get(`id:${cid}`)
      if (cname) return idByKey.get(`name:${cname}`)
      return undefined
    }

    // 担当者：IDがあれば更新、なければ新規（同じファイルを2回取り込んでも重複しない）
    for (const r of contactRows) {
      const companyId = resolve(r)
      if (!companyId) continue
      const who = str(r["companyName"]) ?? str(r["companyId"]) ?? ""
      const name = str(r["name"])
      if (!name) { results.errors.push(`CompanyContacts（${who}）: 担当者の氏名がありません`); continue }
      const contactId = str(r["id"])
      try {
        const existing = contactId ? await prisma.devCompanyContact.findUnique({ where: { id: contactId } }) : null
        if (existing && existing.companyId !== companyId) {
          results.errors.push(`CompanyContacts（${who} / ${name}）: 担当者IDが別の会社のものです`)
          continue
        }
        const fields = {
          name,
          nameKana: str(r["nameKana"]),
          email: str(r["email"]),
          phone: str(r["phone"]),
          department: str(r["department"]),
          position: str(r["position"]),
          isPrimary: isChecked(r["isPrimary"]),
          notes: str(r["notes"]),
        }
        if (existing) {
          await prisma.devCompanyContact.update({ where: { id: existing.id }, data: fields })
        } else {
          await prisma.devCompanyContact.create({
            data: { ...(contactId ? { id: contactId } : {}), companyId, ...fields },
          })
        }
      } catch (e) {
        results.errors.push(`CompanyContacts（${who} / ${name}）: ${e}`)
      }
    }

    // 種別：名前でマスタと突き合わせ、紐づけを追加する（外すことはしない）
    const typeMasters = new Map((await prisma.devCompanyTypeMaster.findMany({ select: { id: true, name: true } })).map((m) => [m.name, m.id]))
    for (const r of typeRows) {
      const companyId = resolve(r)
      if (!companyId) continue
      const who = str(r["companyName"]) ?? str(r["companyId"]) ?? ""
      const typeName = str(r["typeMasterName"])
      if (!typeName) continue
      const typeMasterId = typeMasters.get(typeName)
      if (!typeMasterId) { results.errors.push(`CompanyTypes（${who}）: 種別「${typeName}」はマスタにありません`); continue }
      try {
        await prisma.devCompanyType.upsert({
          where: { companyId_typeMasterId: { companyId, typeMasterId } },
          update: {},
          create: { companyId, typeMasterId },
        })
      } catch (e) {
        results.errors.push(`CompanyTypes（${who} / ${typeName}）: ${e}`)
      }
    }

    // 対象年度：名前でマスタと突き合わせ、紐づけを追加する（外すことはしない）
    const yearMasters = new Map((await prisma.devTargetYearMaster.findMany({ select: { id: true, name: true } })).map((m) => [m.name, m.id]))
    for (const r of yearRows) {
      const companyId = resolve(r)
      if (!companyId) continue
      const who = str(r["companyName"]) ?? str(r["companyId"]) ?? ""
      const yearName = str(r["targetYearName"])
      if (!yearName) continue
      const targetYearId = yearMasters.get(yearName)
      if (!targetYearId) { results.errors.push(`CompanyTargetYears（${who}）: 年度「${yearName}」はマスタにありません`); continue }
      try {
        await prisma.devCompanyTargetYear.upsert({
          where: { companyId_targetYearId: { companyId, targetYearId } },
          update: {},
          create: { companyId, targetYearId },
        })
      } catch (e) {
        results.errors.push(`CompanyTargetYears（${who} / ${yearName}）: ${e}`)
      }
    }

    // 最初の1回だけ：対応する会社がない行を数えて知らせる
    if (offset === 0) {
      const allIds = new Set(companyRows.map((r) => str(r["id"])).filter((v): v is string => !!v))
      const idlessNames = new Set(companyRows.filter((r) => !str(r["id"])).map((r) => str(r["name"])).filter((v): v is string => !!v))
      const isOrphan = (r: Row) => {
        const cid = str(r["companyId"])
        const cname = str(r["companyName"])
        if (cid) return !allIds.has(cid)
        if (cname) return !idlessNames.has(cname)
        return true
      }
      const sheetsToCheck: [string, Row[]][] = [
        ["CompanyContacts", contactRows], ["CompanyTypes", typeRows], ["CompanyTargetYears", yearRows],
      ]
      for (const [sheetName, rows] of sheetsToCheck) {
        const n = rows.filter(isOrphan).length
        if (n > 0) results.errors.push(`${sheetName}: 対応する会社がない行が${n}件あります（取り込まれません）`)
      }
    }

    const nextOffset = offset + chunk.length
    return NextResponse.json({ ...results, total, nextOffset, done: nextOffset >= total })
  } catch (e) {
    console.error(e)
    return NextResponse.json({ error: "インポートに失敗しました" }, { status: 500 })
  }
}
