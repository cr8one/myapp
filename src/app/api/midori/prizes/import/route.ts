import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireMidoriOrganizer, getCurrentEvent, parsePrizeInput, PRIZE_SHEET, PRIZE_COLS, type PrizeInput } from "@/lib/midori"
import { readXlsxWorkbook } from "@/lib/xlsx-io"
import { createAuditLog } from "@/lib/audit"

const MAX_FILE_SIZE = 5 * 1024 * 1024
const MAX_ROWS = 2000

// 取り込みで変える項目（画像は変えない）
type PrizeFields = Omit<PrizeInput, "image_key">
type FieldKey = Exclude<keyof PrizeFields, "prize_no">
const OPTIONAL_KEYS = ["model_no", "description", "url", "price"] as const

type Plan = {
  creates: PrizeFields[]
  updates: { id: string; before: Partial<PrizeFields>; after: Partial<PrizeFields>; label: string }[]
  unchanged: number
  errors: string[]
}

// Excelの行を、追加・更新・変更なし・エラーに分ける。
// 列がないExcel（型番の列がない、など）では、その項目を更新しない（ユーザーマスタの取り込みと同じ）
function makePlan(rows: Record<string, unknown>[], existing: { id: string; prize_no: number; name: string; model_no: string | null; description: string | null; url: string | null; price: number | null }[]): Plan {
  const plan: Plan = { creates: [], updates: [], unchanged: 0, errors: [] }
  const byNo = new Map(existing.map((p) => [p.prize_no, p]))
  const seen = new Map<number, number>() // 景品番号 → 最初に出た行番号

  const header = rows[0] ?? {}
  const hasCol = (k: keyof typeof PRIZE_COLS) => PRIZE_COLS[k] in header

  rows.forEach((row, idx) => {
    // __rowNum__ は SheetJS が付ける、0始まりのシート上の行位置（見出しが0）
    const rowNum = (row as { __rowNum__?: number }).__rowNum__
    const line = typeof rowNum === "number" ? rowNum + 1 : idx + 2

    // 中身がまったくない行は、飛ばす
    if (Object.values(row).every((v) => v === null || String(v).trim() === "")) return

    const parsed = parsePrizeInput(
      {
        prize_no: row[PRIZE_COLS.prize_no],
        name: row[PRIZE_COLS.name],
        model_no: row[PRIZE_COLS.model_no],
        description: row[PRIZE_COLS.description],
        url: row[PRIZE_COLS.url],
        price: row[PRIZE_COLS.price],
      },
      () => false, // 画像のキーは受け付けない（渡さない）
    )
    if (!parsed.ok) { plan.errors.push(`${line}行目：${parsed.error}`); return }
    const d = parsed.data

    const firstLine = seen.get(d.prize_no)
    if (firstLine !== undefined) {
      plan.errors.push(`${line}行目：景品番号 ${d.prize_no} が、${firstLine}行目と重なっています`)
      return
    }
    seen.set(d.prize_no, line)

    const cur = byNo.get(d.prize_no)
    if (!cur) {
      plan.creates.push({
        prize_no: d.prize_no,
        name: d.name,
        model_no: hasCol("model_no") ? d.model_no : null,
        description: hasCol("description") ? d.description : null,
        url: hasCol("url") ? d.url : null,
        price: hasCol("price") ? d.price : null,
      })
      return
    }

    // 変わった項目だけを集める
    const before: Partial<PrizeFields> = {}
    const after: Partial<PrizeFields> = {}
    const keys: FieldKey[] = ["name", ...OPTIONAL_KEYS.filter((k) => hasCol(k))]
    for (const k of keys) {
      if (cur[k] !== d[k]) {
        ;(before as Record<string, unknown>)[k] = cur[k]
        ;(after as Record<string, unknown>)[k] = d[k]
      }
    }
    if (Object.keys(after).length === 0) { plan.unchanged++; return }
    plan.updates.push({ id: cur.id, before, after, label: `${d.prize_no} ${d.name}` })
  })
  return plan
}

// みどり会：景品をExcelから取り込む（幹事）。今の年度が対象。
// 景品番号があれば更新（画像は変えない）、なければ追加。Excelにない景品は消さない。
// dry_run=1 なら、書き込まずに、件数とエラーだけを返す
export async function POST(req: Request) {
  const { user, denied } = await requireMidoriOrganizer()
  if (denied) return denied

  const event = await getCurrentEvent()
  if (!event) return NextResponse.json({ error: "先に年度の設定を登録してください" }, { status: 400 })

  const formData = await req.formData().catch(() => null)
  const file = formData?.get("file")
  if (!(file instanceof File)) return NextResponse.json({ error: "ファイルがありません" }, { status: 400 })
  if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "ファイルが大きすぎます（5MBまで）" }, { status: 400 })
  const dryRun = formData?.get("dry_run") === "1"

  let rows: Record<string, unknown>[]
  try {
    const sheets = readXlsxWorkbook(Buffer.from(await file.arrayBuffer()))
    // 「景品」シートを優先し、なければ先頭のシートを読む
    rows = sheets[PRIZE_SHEET] ?? Object.values(sheets)[0] ?? []
  } catch {
    return NextResponse.json({ error: "Excelファイルを読み込めませんでした" }, { status: 400 })
  }
  if (rows.length === 0) return NextResponse.json({ error: "データがありません" }, { status: 400 })
  if (rows.length > MAX_ROWS) return NextResponse.json({ error: `行が多すぎます（${MAX_ROWS}行まで）` }, { status: 400 })
  const header = rows[0]
  if (!(PRIZE_COLS.prize_no in header) || !(PRIZE_COLS.name in header)) {
    return NextResponse.json({ error: `1行目に「${PRIZE_COLS.prize_no}」と「${PRIZE_COLS.name}」の列が必要です` }, { status: 400 })
  }

  const existing = await prisma.midoriPrize.findMany({ where: { event_id: event.id } })
  const plan = makePlan(rows, existing)
  const summary = {
    year: event.year,
    created: plan.creates.length,
    updated: plan.updates.length,
    unchanged: plan.unchanged,
    errors: plan.errors,
  }
  if (dryRun) return NextResponse.json({ ok: true, dry_run: true, ...summary })

  let createdRows: { id: string; prize_no: number; name: string }[]
  try {
    createdRows = await prisma.$transaction(async (tx) => {
      const out: { id: string; prize_no: number; name: string }[] = []
      for (const c of plan.creates) {
        const r = await tx.midoriPrize.create({ data: { event_id: event.id, ...c } })
        out.push({ id: r.id, prize_no: r.prize_no, name: r.name })
      }
      for (const u of plan.updates) {
        await tx.midoriPrize.update({ where: { id: u.id }, data: u.after })
      }
      return out
    }, { maxWait: 10000, timeout: 120000 })
  } catch (e) {
    const code = (e as { code?: string }).code
    // 確認のあとで、ほかの人が同じ番号を登録した・景品を消した
    if (code === "P2002" || code === "P2025") {
      return NextResponse.json({ error: "確認のあとで、ほかの人が景品を変えました。もう一度取り込んでください" }, { status: 409 })
    }
    throw e
  }

  for (const r of createdRows) {
    const data = plan.creates.find((c) => c.prize_no === r.prize_no)
    await createAuditLog({
      userId: user.id, service: "midori", action: "CREATE",
      targetModel: "MidoriPrize", targetId: r.id, targetLabel: `${r.prize_no} ${r.name}`,
      diff: data ?? null,
    })
  }
  for (const u of plan.updates) {
    await createAuditLog({
      userId: user.id, service: "midori", action: "UPDATE",
      targetModel: "MidoriPrize", targetId: u.id, targetLabel: u.label,
      diff: { before: u.before, after: u.after },
    })
  }

  return NextResponse.json({ ok: true, dry_run: false, ...summary })
}
