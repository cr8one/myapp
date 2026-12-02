"use client"
import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Plus, Trash2, Copy, Lock, Unlock } from "lucide-react"
import { calcEstimate, stripOverrides } from "@/lib/estimate/estimate"
import type { EstimateResult, OtherLineInput, PressGroupInput } from "@/lib/estimate/estimate"
import {
  clearFormOverrides, emptyBody, emptyGroup, emptyHeader, freezeFormData, MAX_GROUPS, MAX_OTHERS, MAX_PLATE_MAKING, MAX_PROC, toEngineInput,
} from "@/lib/estimate/form-types"
import type { EstimateBody, EstimateHeader } from "@/lib/estimate/form-types"
import type { PaperLineInput } from "@/lib/estimate/paper"
import type { PlateMakingInput } from "@/lib/estimate/plate"
import type { ProcLineInput } from "@/lib/estimate/proc"
import { DIGIPAK_LABEL, reviveStd } from "@/lib/estimate/std-json"
import type { EstimateStdJson } from "@/lib/estimate/std-json"
import EstimatePaper from "./estimate-paper"
import EstimateWorkspace from "./estimate-workspace"

type Standard = { id: string; name: string; is_archived: boolean }
type Category = { id: string; name: string; default_standard_id: string | null; customer_name: string | null }
type Loaded = {
  id: string | null
  estimateNo: string
  category: { id: string; name: string }
  standardId: string
  header: EstimateHeader
  body: EstimateBody
  confirmed: boolean
  storedResult: EstimateResult | null
  stdJson: EstimateStdJson | null
  standards: Standard[]
}

const HAN = ["", "4/6判", "菊判", "L判", "K判", "A判"]
const SIZE_KINDS: [string, string][] = [["", "全判"], ["半切", "半切"], ["3切", "3切"], ["4切", "4切"], ["8切", "8切"]]
const PRINT_KINDS: [string, string][] = [["", "薄紙"], ["厚紙印刷", "厚紙"], ["UV薄紙印刷", "UV薄紙"], ["UV厚紙印刷", "UV厚紙"]]
const PROOFS = ["", "初校", "再校", "三校", "四校", "念校"]
const COLORS = ["", "色校正", "青焼き"]
const BASIS = ["", "個", "通1", "通2", "通3", "通4"]
const TRAY_LABELS = [1, 2, 3, 4].map(n => `デジパックトレイ代 (${n}枚貼り)`)

const inputCls = "w-full border border-gray-300 rounded px-2 py-1 text-sm bg-white disabled:bg-gray-50 disabled:text-gray-500"
const cellCls = "border border-gray-300 rounded px-1.5 py-1 text-sm bg-white text-right tabular-nums disabled:bg-gray-50"
const fmt = (v: number | null | undefined, d = 4) => (v === null || v === undefined ? "" : v.toLocaleString("ja-JP", { maximumFractionDigits: d }))
const today = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)

function parseNum(t: string): number | null {
  const s = t.normalize("NFKC").replace(/[,\s]/g, "")
  if (s === "") return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

const manualCls = "border border-amber-400 bg-amber-50 rounded px-1.5 py-1 text-sm text-right tabular-nums disabled:text-gray-600"

function NumField(props: { value: number | null; onChange: (v: number | null) => void; className?: string; placeholder?: string; disabled?: boolean; width?: string; hl?: boolean }) {
  const { value, onChange, className, placeholder, disabled, width, hl } = props
  const [text, setText] = useState(value === null ? "" : String(value))
  useEffect(() => {
    if (parseNum(text) !== value) setText(value === null ? "" : String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      disabled={disabled}
      placeholder={placeholder}
      value={text}
      onChange={e => {
        setText(e.target.value)
        onChange(parseNum(e.target.value))
      }}
      className={`${hl && value !== null ? manualCls : className ?? cellCls} ${width ?? "w-full"}`}
    />
  )
}

function Field(props: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={`block space-y-0.5 ${props.className ?? ""}`}>
      <span className="text-[11px] text-gray-500">{props.label}</span>
      {props.children}
    </label>
  )
}

// 金額の欄：空欄なら自動計算（薄い文字で、自動計算の値を出す）。入力すると、その金額が優先される
function AmountCell(props: { label: string; manual: number | null | undefined; ref0: number | null | undefined; onChange: (v: number | null) => void }) {
  return (
    <div className="px-2 py-1 bg-slate-50 rounded">
      <div className="text-[10px] text-gray-400">{props.label}{props.manual != null ? "（手入力）" : "（空欄＝自動）"}</div>
      <NumField value={props.manual ?? null} onChange={props.onChange} placeholder={fmt(props.ref0, 0)} hl />
    </div>
  )
}

function ResultCell(props: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="px-2 py-1 bg-slate-50 rounded text-right">
      <div className="text-[10px] text-gray-400 text-left">{props.label}</div>
      <div className={`tabular-nums text-sm ${props.strong ? "font-bold text-slate-900" : "text-gray-800"}`}>{props.value || "　"}</div>
    </div>
  )
}

// ================= 読み込み =================
export default function EstimateEditor(props: { mode: "new"; categoryId: string } | { mode: "edit"; id: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState("")
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion(v => v + 1), [])
  const mode = props.mode
  const key = props.mode === "new" ? props.categoryId : props.id

  useEffect(() => {
    let alive = true
    const run = async () => {
      setError("")
      const sRes = await fetch("/api/estimates/standards")
      const standards: Standard[] = sRes.ok ? await sRes.json() : []
      if (mode === "new") {
        const cRes = await fetch("/api/estimates/categories")
        const cats: Category[] = cRes.ok ? await cRes.json() : []
        const cat = cats.find(c => c.id === key)
        if (!cat) return alive && setError("見積区分が見つかりません")
        const std = standards.find(s => s.id === cat.default_standard_id && !s.is_archived) ?? standards.find(s => !s.is_archived)
        if (!std) return alive && setError("使える基準がありません。見積書マスタ（基準）を登録してください")
        const r = await fetch(`/api/estimates/std/${std.id}`)
        if (!r.ok) return alive && setError("基準の値を読み込めませんでした")
        const stdJson: EstimateStdJson = await r.json()
        if (!alive) return
        setLoaded({
          id: null,
          estimateNo: "",
          category: { id: cat.id, name: cat.name },
          standardId: std.id,
          header: { ...emptyHeader(), customer_name: cat.customer_name ?? "", issue_date: today() },
          body: { ...emptyBody(), groups: [emptyGroup()] },
          confirmed: false,
          storedResult: null,
          stdJson,
          standards,
        })
        return
      }
      const r = await fetch(`/api/estimates/${key}`)
      const d = await r.json().catch(() => null)
      if (!r.ok) return alive && setError(d?.error ?? "読み込みに失敗しました")
      if (!alive) return
      setLoaded({
        id: d.estimate.id,
        estimateNo: d.estimate.estimate_no,
        category: d.estimate.category ?? { id: "", name: "" },
        standardId: d.estimate.standard.id,
        header: d.header,
        body: d.body,
        confirmed: d.estimate.is_confirmed,
        storedResult: d.result as EstimateResult | null,
        stdJson: d.std,
        standards,
      })
    }
    run()
    return () => { alive = false }
  }, [mode, key, version])

  if (error) return <div className="p-6 text-sm text-red-600">{error}</div>
  if (!loaded) return <div className="p-6 text-sm text-gray-400">読み込み中...</div>
  return <EstimateForm key={`${key}-${version}`} loaded={loaded} reload={reload} />
}

// ================= フォーム本体 =================
function EstimateForm({ loaded, reload }: { loaded: Loaded; reload: () => void }) {
  const router = useRouter()
  const locked = loaded.confirmed
  const [header, setHeader] = useState<EstimateHeader>(loaded.header)
  const [body, setBody] = useState<EstimateBody>(loaded.body)
  const [standardId, setStandardId] = useState(loaded.standardId)
  const [stdJson, setStdJson] = useState<EstimateStdJson | null>(loaded.stdJson)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [showPaper, setShowPaper] = useState(false)
  const [sel, setSel] = useState(0)
  const gi = Math.min(sel, Math.max(body.groups.length - 1, 0))

  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = "" }
    window.addEventListener("beforeunload", h)
    return () => window.removeEventListener("beforeunload", h)
  }, [dirty])

  const std = useMemo(() => (stdJson ? reviveStd(stdJson) : null), [stdJson])
  const live = useMemo(() => (std ? calcEstimate(toEngineInput(header, body), std) : null), [std, header, body])
  const result: EstimateResult | null = locked ? loaded.storedResult : live
  // 手入力をすべて外した、自動計算だけの結果（薄い文字で見せる）。確定済みは、保存した結果を見せる
  const auto = useMemo(() => (std ? calcEstimate(stripOverrides(toEngineInput(header, body)), std) : null), [std, header, body])
  const ref: EstimateResult | null = locked ? loaded.storedResult : auto

  // 基準が変わって、保存時の金額と、今の自動計算が違うときのお知らせ
  const [stale, setStale] = useState<{ stored: number; now: number } | null>(null)
  const [copyOpen, setCopyOpen] = useState(false)
  useEffect(() => {
    const sr = loaded.storedResult
    if (!locked && loaded.id && sr && live && (sr.total !== live.total || sr.amount !== live.amount)) {
      setStale({ stored: sr.amount, now: live.amount })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- 更新の部品 ----
  const setH = <K extends keyof EstimateHeader>(k: K, v: EstimateHeader[K]) => { setHeader(h => ({ ...h, [k]: v })); setDirty(true) }
  const setB = (patch: Partial<EstimateBody>) => { setBody(b => ({ ...b, ...patch })); setDirty(true) }
  const META = new Set(["partName", "manualPlateAmount", "manualPrintAmount"])
  const released = (had: boolean) => { if (had) setNotice("この行の内容を変えたので、金額の固定（手入力）を解除しました。もう一度固定するには、金額の欄に入力してください") }
  const updGroup = (i: number, patch: Partial<PressGroupInput>, release = false) => {
    const g = body.groups[i]
    const rel = release || Object.keys(patch).some(k => !META.has(k) && k !== "paper")
    const had = g.paper.manualAmount != null || g.manualPlateAmount != null || g.manualPrintAmount != null
    const paper = { ...(patch.paper ?? g.paper), ...(rel ? { manualAmount: null } : {}) }
    const next: PressGroupInput = { ...g, ...patch, paper, ...(rel ? { manualPlateAmount: null, manualPrintAmount: null } : {}) }
    setB({ groups: body.groups.map((x, k) => (k === i ? next : x)) })
    if (rel) released(had)
  }
  const updPaper = (i: number, patch: Partial<PaperLineInput>) => {
    const g = body.groups[i]
    updGroup(i, { paper: { ...g.paper, ...patch } }, Object.keys(patch).some(k => k !== "manualAmount"))
  }
  const updColors = (i: number, patch: { colorsFront?: number | null; colorsBack?: number | null }) => {
    const g = body.groups[i]
    const front = patch.colorsFront !== undefined ? patch.colorsFront : g.colorsFront ?? null
    const back = patch.colorsBack !== undefined ? patch.colorsBack : g.colorsBack ?? null
    updGroup(i, { colorsFront: front, colorsBack: back, paper: { ...g.paper, colors: (front ?? 0) + (back ?? 0) } }, true)
  }
  // 行の内容（数量・単価・台数など）を変えたら、その行の金額の固定は外れる。名前（内容）だけの修正では、外れない
  const patchLine = <T extends { manualAmount?: number | null }>(item: T, patch: Partial<T>): T => {
    const rel = Object.keys(patch).some(k => k !== "manualAmount" && k !== "label")
    if (rel) released(item.manualAmount != null)
    return { ...item, ...patch, ...(rel ? { manualAmount: null } : {}) } as T
  }
  const updPlateMaking = (i: number, patch: Partial<PlateMakingInput>) =>
    setB({ plateMaking: body.plateMaking.map((l, k) => (k === i ? patchLine(l, patch) : l)) })
  const updProc = (i: number, patch: Partial<ProcLineInput>) =>
    setB({ proc: body.proc.map((l, k) => (k === i ? patchLine(l, patch) : l)) })
  const updOther = (i: number, patch: Partial<OtherLineInput>) =>
    setB({ others: body.others.map((l, k) => (k === i ? patchLine(l, patch) : l)) })
  const updStuff = (patch: { stuffQty?: number | null; stuffPrice?: number | null }) => {
    released(body.stuffManualAmount != null)
    setB({ ...patch, stuffManualAmount: null })
  }

  const changeStandard = async (id: string) => {
    if (id === standardId) return
    setError("")
    const r = await fetch(`/api/estimates/std/${id}`)
    if (!r.ok) { setError("基準の値を読み込めませんでした"); return }
    setStdJson(await r.json())
    setStandardId(id)
    setDirty(true)
  }

  // ---- 保存・確定など ----
  const payload = () => ({ category_id: loaded.category.id, standard_id: standardId, header, body })
  const save = async (): Promise<string | null> => {
    setSaving(true)
    setError("")
    setNotice("")
    const res = loaded.id
      ? await fetch(`/api/estimates/${loaded.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload()) })
      : await fetch("/api/estimates", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload()) })
    const d = await res.json().catch(() => null)
    setSaving(false)
    if (!res.ok) { setError(d?.error ?? "保存に失敗しました"); return null }
    setDirty(false)
    return loaded.id ?? (d.id as string)
  }
  const onSave = async () => {
    const id = await save()
    if (!id) return
    if (!loaded.id) router.replace(`/dashboard/estimates/${id}`)
    else { setNotice("保存しました"); }
  }
  const onConfirm = async () => {
    if (!confirm("確定します。確定すると、この時点の単価で固定され、基準を直しても変わりません。よろしいですか？")) return
    const id = await save()
    if (!id) return
    const res = await fetch(`/api/estimates/${id}/confirm`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmed: true }) })
    const d = await res.json().catch(() => null)
    if (!res.ok) { setError(d?.error ?? "確定に失敗しました"); return }
    if (!loaded.id) router.replace(`/dashboard/estimates/${id}`)
    else reload()
  }
  const onUnconfirm = async () => {
    if (!confirm("確定を取り消します。確定していたときの金額は、固定されたまま、編集に戻ります（勝手に再計算されません）。よろしいですか？")) return
    const res = await fetch(`/api/estimates/${loaded.id}/confirm`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmed: false }) })
    const d = await res.json().catch(() => null)
    if (!res.ok) { setError(d?.error ?? "取り消しに失敗しました"); return }
    reload()
  }
  const onCopy = async (mode: "price" | "amount" | "recalc") => {
    if (dirty && !confirm("未保存の変更は、複製に含まれません。複製しますか？")) return
    const res = await fetch(`/api/estimates/${loaded.id}/copy`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode }) })
    const d = await res.json().catch(() => null)
    if (!res.ok) { setError(d?.error ?? "複製に失敗しました"); return }
    setDirty(false)
    router.push(`/dashboard/estimates/${d.id}`)
  }
  const onDelete = async () => {
    if (!confirm(`${loaded.estimateNo} を削除しますか？`)) return
    const res = await fetch(`/api/estimates/${loaded.id}`, { method: "DELETE" })
    const d = await res.json().catch(() => null)
    if (!res.ok) { setError(d?.error ?? "削除に失敗しました"); return }
    setDirty(false)
    router.push("/dashboard/estimates")
  }

  // 保存時の結果を、手入力として固定する（基準が変わったときのお知らせから）
  const freezeStored = (mode: "price" | "amount") => {
    if (!loaded.storedResult) return
    const f = freezeFormData(header, body, loaded.storedResult, mode)
    setHeader(f.header)
    setBody(f.body)
    setStale(null)
    setDirty(true)
    setNotice(mode === "price" ? "保存時の単価を固定しました。保存すると反映されます" : "保存時の金額を固定しました。保存すると反映されます")
  }
  const clearAll = () => {
    if (!confirm("手入力（数量・単価・金額・営業費率など）を、すべて外して、自動計算に戻します。製版や加工の手入力の単価も外れるので、金額が大きく変わることがあります。よろしいですか？")) return
    const f = clearFormOverrides(header, body)
    setHeader(f.header)
    setBody(f.body)
    setDirty(true)
    setNotice("手入力を、すべて外しました。保存するまで、反映されません")
  }

  const cat = std ? stdJson?.catalog : undefined
  const hasDigipak = body.proc.some(l => l.label === DIGIPAK_LABEL)
  const order = (header.main_qty ?? 0) + (header.sample_qty ?? 0)
  const rateHint = std ? `新譜 ${fmt((std.salesRateNew ?? 0) * 100, 2)}%／旧譜 ${fmt((std.salesRateOld ?? 0) * 100, 2)}%` : ""

  return (
    <div className={`p-4 mx-auto ${showPaper ? "" : "max-w-[1500px]"}`}>
      {/* 上のバー */}
      <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <Link href="/dashboard/estimates" className="text-sm text-gray-500 hover:text-gray-700">← 見積一覧</Link>
          <h1 className="text-lg font-bold text-gray-900">{loaded.estimateNo ? `見積書 ${loaded.estimateNo}` : "見積書（新規）"}</h1>
          <span className="text-xs text-gray-500">{loaded.category.name}</span>
          <span className={`text-xs px-2 py-0.5 rounded ${locked ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{locked ? "確定" : "仮"}</span>
          {dirty && <span className="text-xs text-blue-600">未保存の変更があります</span>}
          <button type="button" onClick={() => setShowPaper(s => !s)} className={`px-3 py-1 text-xs border rounded-lg ${showPaper ? "bg-slate-700 text-white border-slate-700" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}>紙面イメージ</button>
        </div>
        <div className="flex items-center gap-2">
          {!locked && (
            <>
              <button onClick={clearAll} className="px-3 py-1.5 text-xs text-gray-500 hover:text-gray-800">手入力をすべて外す</button>
              <button onClick={onSave} disabled={saving} className="px-4 py-1.5 bg-slate-700 text-white text-sm rounded-lg hover:bg-slate-800 disabled:opacity-40">{saving ? "保存中..." : "保存"}</button>
              <button onClick={onConfirm} disabled={saving} className="flex items-center gap-1 px-3 py-1.5 border border-emerald-600 text-emerald-700 text-sm rounded-lg hover:bg-emerald-50 disabled:opacity-40"><Lock className="w-4 h-4" />確定</button>
            </>
          )}
          {locked && (
            <button onClick={onUnconfirm} className="flex items-center gap-1 px-3 py-1.5 border border-amber-600 text-amber-700 text-sm rounded-lg hover:bg-amber-50"><Unlock className="w-4 h-4" />確定を取り消す</button>
          )}
          {loaded.id && (
            <>
              <button onClick={() => setCopyOpen(o => !o)} className="flex items-center gap-1 px-3 py-1.5 border border-slate-300 text-slate-700 text-sm rounded-lg hover:bg-slate-50"><Copy className="w-4 h-4" />複製</button>
              {!locked && <button onClick={onDelete} className="flex items-center gap-1 px-3 py-1.5 border border-red-300 text-red-600 text-sm rounded-lg hover:bg-red-50"><Trash2 className="w-4 h-4" />削除</button>}
            </>
          )}
        </div>
      </div>
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      {notice && <p className="mb-3 text-sm text-emerald-700">{notice}</p>}
      {locked && <p className="mb-3 text-xs text-gray-500">確定済みです。確定したときの結果を表示しています。変更するには、「確定を取り消す」を押してください（確定していたときの金額は、固定されたまま、編集に戻ります）。</p>}

      {copyOpen && loaded.id && (
        <div className="mb-3 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
          <p className="text-sm font-medium text-gray-700">どのように、引き継いで複製しますか？（新しい番号の、仮の見積書ができます）</p>
          <div className="grid grid-cols-3 gap-3 text-sm">
            <button onClick={() => onCopy("price")} className="p-3 text-left bg-white border border-slate-300 rounded-lg hover:border-slate-500">
              <div className="font-medium text-gray-900">単価を引き継ぐ（おすすめ）</div>
              <div className="text-xs text-gray-500 mt-1">各行の単価と営業費率を、そのまま固定して写します。本番数などを変えると、金額は再計算されますが、単価は元のままです。再見積もり向きです。</div>
            </button>
            <button onClick={() => onCopy("amount")} className="p-3 text-left bg-white border border-slate-300 rounded-lg hover:border-slate-500">
              <div className="font-medium text-gray-900">金額をそのまま引き継ぐ</div>
              <div className="text-xs text-gray-500 mt-1">各行の金額と営業費を固定して写します。元の見積書と、同じ金額になります。</div>
            </button>
            <button onClick={() => onCopy("recalc")} className="p-3 text-left bg-white border border-slate-300 rounded-lg hover:border-slate-500">
              <div className="font-medium text-gray-900">自動計算し直す</div>
              <div className="text-xs text-gray-500 mt-1">入力だけを写して、今の基準で、計算し直します。手入力の値は、そのまま残ります。</div>
            </button>
          </div>
          <button onClick={() => setCopyOpen(false)} className="text-xs text-gray-500 hover:text-gray-700">閉じる</button>
        </div>
      )}

      {stale && !locked && (
        <div className="mb-3 p-3 bg-amber-50 border border-amber-300 rounded-xl text-sm space-y-2">
          <p className="text-amber-900">保存したときの金額（{fmt(stale.stored, 0)}円）と、今の自動計算（{fmt(stale.now, 0)}円）が、違っています。基準が変わった可能性があります。どちらを使いますか？</p>
          <div className="flex gap-2 flex-wrap">
            <button onClick={() => freezeStored("price")} className="px-3 py-1.5 bg-white border border-amber-400 text-amber-900 rounded-lg hover:bg-amber-100">保存時の単価に固定する</button>
            <button onClick={() => freezeStored("amount")} className="px-3 py-1.5 bg-white border border-amber-400 text-amber-900 rounded-lg hover:bg-amber-100">保存時の金額に固定する</button>
            <button onClick={() => setStale(null)} className="px-3 py-1.5 text-amber-900 hover:underline">今の自動計算のまま使う</button>
          </div>
        </div>
      )}

      <EstimateWorkspace
        estimateNo={loaded.estimateNo}
        header={header}
        body={body}
        locked={locked}
        result={result}
        cat={cat}
        standards={loaded.standards}
        standardId={standardId}
        changeStandard={changeStandard}
        order={order}
        rateHint={rateHint}
        hasDigipak={hasDigipak}
        sel={gi}
        setSel={setSel}
        setH={setH}
        setB={setB}
        updGroup={updGroup}
        updPaper={updPaper}
        updColors={updColors}
        updPlateMaking={updPlateMaking}
        updProc={updProc}
        updOther={updOther}
        updStuff={updStuff}
        paper={showPaper ? <EstimatePaper estimateNo={loaded.estimateNo} confirmed={locked} header={header} body={body} result={result} /> : null}
      />
    </div>
  )
}