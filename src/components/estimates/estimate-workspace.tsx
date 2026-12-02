"use client"
import { useEffect, useState } from "react"
import type { KeyboardEvent, ReactNode } from "react"
import { Plus, Trash2 } from "lucide-react"
import { emptyGroup, MAX_GROUPS, MAX_OTHERS, MAX_PLATE_MAKING, MAX_PROC } from "@/lib/estimate/form-types"
import type { EstimateBody, EstimateHeader } from "@/lib/estimate/form-types"
import type { EstimateResult, OtherLineInput, PressGroupInput } from "@/lib/estimate/estimate"
import type { PaperLineInput } from "@/lib/estimate/paper"
import type { PlateMakingInput } from "@/lib/estimate/plate"
import type { ProcLineInput } from "@/lib/estimate/proc"
import type { EstimateStdJson } from "@/lib/estimate/std-json"
import { AutoTextarea, GsmPicker } from "./estimate-fields"

// 見積書の編集画面の本体。左：紙面と同じ並びの入力表／右：補助情報（基準・行の詳細・DVデジ・メモ）

type Props = {
  estimateNo: string
  header: EstimateHeader
  body: EstimateBody
  locked: boolean
  result: EstimateResult | null
  cat: EstimateStdJson["catalog"] | undefined
  standards: { id: string; name: string; is_archived: boolean }[]
  standardId: string
  changeStandard: (id: string) => void
  order: number
  rateHint: string
  hasDigipak: boolean
  sel: number
  setSel: (i: number) => void
  setH: <K extends keyof EstimateHeader>(k: K, v: EstimateHeader[K]) => void
  setB: (patch: Partial<EstimateBody>) => void
  updGroup: (i: number, patch: Partial<PressGroupInput>, release?: boolean) => void
  updPaper: (i: number, patch: Partial<PaperLineInput>) => void
  updColors: (i: number, patch: { colorsFront?: number | null; colorsBack?: number | null }) => void
  updPlateMaking: (i: number, patch: Partial<PlateMakingInput>) => void
  updProc: (i: number, patch: Partial<ProcLineInput>) => void
  updOther: (i: number, patch: Partial<OtherLineInput>) => void
  updStuff: (patch: { stuffQty?: number | null; stuffPrice?: number | null }) => void
  paper: ReactNode
}

type Opt = [string, string]
const opt = (a: string[]): Opt[] => a.map((v): Opt => [v, v || "—"])
const HAN = opt(["", "4/6判", "菊判", "L判", "K判", "A判"])
const SIZE_KINDS: Opt[] = [["", "全判"], ["半切", "半切"], ["3切", "3切"], ["4切", "4切"], ["8切", "8切"]]
const PRINT_KINDS: Opt[] = [["", "薄紙印刷"], ["厚紙印刷", "厚紙印刷"], ["UV薄紙印刷", "UV薄紙印刷"], ["UV厚紙印刷", "UV厚紙印刷"]]
const PROOFS = opt(["", "初校", "再校", "三校", "四校", "念校"])
const COLORS = opt(["", "色校正", "青焼き"])
const BASIS = opt(["", "個", "通1", "通2", "通3", "通4"])
const DV_FACES = opt(["", "2面", "3面", "4面", "5面", "6面"])
const TRAY_LABELS = [1, 2, 3, 4].map(n => `デジパックトレイ代 (${n}枚貼り)`)

const COLS = "minmax(9rem,3fr) 5rem 7rem 5rem 7rem 6rem 7rem 2rem"
const LINE = "border-indigo-900/50"
const inCls = "w-full h-8 px-1.5 text-sm focus:bg-sky-100 focus:outline-none disabled:text-gray-800"
const numCls = `${inCls} tabular-nums placeholder:text-gray-400`
const roCls = "h-8 px-1.5 text-sm text-right tabular-nums leading-8"
const panel = "p-3 bg-white border border-gray-200 rounded-xl shadow-sm space-y-2"
const boxCls = "w-full border border-gray-300 rounded px-2 py-1 text-sm bg-white disabled:bg-gray-50 disabled:text-gray-500"

const fmtN = (v: number | null | undefined, d = 0, maxD?: number) =>
  v === null || v === undefined ? "" : v.toLocaleString("ja-JP", { minimumFractionDigits: d, maximumFractionDigits: maxD ?? d })

function parseNum(t: string): number | null {
  const s = t.normalize("NFKC").replace(/[,\s]/g, "")
  if (s === "") return null
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

function NumInput(props: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; className: string }) {
  const { value, onChange, placeholder, className } = props
  const [text, setText] = useState(value === null ? "" : String(value))
  useEffect(() => {
    if (parseNum(text) !== value) setText(value === null ? "" : String(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      placeholder={placeholder}
      value={text}
      onChange={e => {
        setText(e.target.value)
        onChange(parseNum(e.target.value))
      }}
      className={className}
    />
  )
}

function withSuffix(el: ReactNode, suffix?: string) {
  if (suffix === undefined) return el
  return (
    <div className="flex items-center">
      <div className="flex-1 min-w-0">{el}</div>
      <span className="pr-1 text-xs text-gray-400 shrink-0">{suffix}</span>
    </div>
  )
}

// 普通の数値の欄（数量・斤量など）
function Num({ value, onChange, locked, suffix }: { value: number | null; onChange: (v: number | null) => void; locked: boolean; suffix?: string }) {
  const el = locked
    ? <div className={roCls}>{fmtN(value, 0, 4)}</div>
    : <NumInput value={value} onChange={onChange} className={`${numCls} text-right bg-transparent`} />
  return <>{withSuffix(el, suffix)}</>
}

// 手入力で上書きできる欄。空欄なら、自動計算の値を薄い文字で出す。入力すると黄色になり、その値が優先される
function Man(props: {
  value: number | null | undefined
  auto: number | null | undefined
  onChange: (v: number | null) => void
  locked: boolean
  d?: number
  maxD?: number
  bold?: boolean
  suffix?: string
}) {
  const { value, auto, onChange, locked, d = 0, maxD, bold, suffix } = props
  const strong = bold ? " font-bold text-base" : ""
  const set = value !== null && value !== undefined
  const el = locked
    ? <div className={`${roCls}${strong}${set ? " bg-amber-100" : ""}`}>{fmtN(set ? value : auto, d, maxD)}</div>
    : <NumInput value={value ?? null} onChange={onChange} placeholder={fmtN(auto, d, maxD)} className={`${numCls} text-right${strong} ${set ? "bg-amber-100" : "bg-transparent"}`} />
  return <>{withSuffix(el, suffix)}</>
}

function Txt({ value, onChange, list, placeholder }: { value: string; onChange: (v: string) => void; list?: string; placeholder?: string }) {
  return <input value={value} list={list} placeholder={placeholder} autoComplete="off" onChange={e => onChange(e.target.value)} className={`${inCls} bg-transparent`} />
}

function Sel({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: Opt[] }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)} className={`${inCls} bg-transparent`}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}

function C({ span = 1, last, children }: { span?: number; last?: boolean; children?: ReactNode }) {
  return <div className={`min-w-0 ${last ? "" : `border-r ${LINE}`}`} style={{ gridColumn: `span ${span}` }}>{children}</div>
}

function Row({ children, on, selected }: { children: ReactNode; on?: () => void; selected?: boolean }) {
  return (
    <div onFocusCapture={on} className={`grid border-b border-slate-200 last:border-b-0 ${selected ? "bg-sky-50" : ""}`} style={{ gridTemplateColumns: COLS }}>
      {children}
    </div>
  )
}

function Del({ onClick, title }: { onClick?: () => void; title?: string }) {
  return (
    <div className="flex items-center justify-center">
      {onClick && (
        <button type="button" onClick={onClick} title={title ?? "この行を削除"} className="p-1 text-gray-300 hover:text-red-500">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  )
}

function Section({ label, children, onAdd, addLabel }: { label: string; children: ReactNode; onAdd?: () => void; addLabel?: string }) {
  return (
    <div className={`flex border-t ${LINE} first:border-t-0`}>
      <div className={`w-8 shrink-0 border-r ${LINE} bg-slate-50 flex items-center justify-center text-sm text-gray-700`} style={{ writingMode: "vertical-rl", letterSpacing: "0.3em" }}>{label}</div>
      <div className="flex-1 min-w-0">
        {children}
        {onAdd && (
          <button type="button" onClick={onAdd} className="flex items-center gap-1 px-2 py-1 text-xs text-slate-500 hover:text-slate-900">
            <Plus className="w-3.5 h-3.5" />{addLabel ?? "行を追加"}
          </button>
        )}
      </div>
    </div>
  )
}

function HRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center">
      <span className="w-12 shrink-0 text-center text-[11px] text-gray-500">{label}</span>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

function FootField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className={`flex items-center border ${LINE} bg-white`}>
      <span className="w-16 shrink-0 text-center text-[11px] text-gray-500">{label}</span>
      <input value={value} autoComplete="off" onChange={e => onChange(e.target.value)} className={`${inCls} bg-transparent`} />
    </div>
  )
}

function Lbl({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="block space-y-0.5">
      <span className="text-[11px] text-gray-500">{text}</span>
      {children}
    </label>
  )
}

// 選んでいる行（用紙・刷版・印刷の1まとまり）の、表に出ない項目
function GroupDetail(props: {
  g: PressGroupInput
  i: number
  result: EstimateResult | null
  updGroup: Props["updGroup"]
  updPaper: Props["updPaper"]
}) {
  const { g, i, result, updGroup, updPaper } = props
  const pr = result?.papers[i]
  return (
    <div className="space-y-2">
      <h2 className="text-xs font-bold text-gray-700">行{i + 1}の詳細{g.partName || g.paper.name ? `（${g.partName || g.paper.name}）` : ""}</h2>
      <Lbl text="用紙サイズ">
        <select value={g.paper.sizeKind} onChange={e => updPaper(i, { sizeKind: e.target.value })} className={boxCls}>
          {SIZE_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </Lbl>
      <div className="grid grid-cols-2 gap-2">
        <Lbl text="各面">
          <NumInput value={g.paper.eachFaces} onChange={v => updPaper(i, { eachFaces: v })} className={`${boxCls} text-right tabular-nums`} />
        </Lbl>
        <Lbl text="特色増し">
          <NumInput value={g.extraColors} onChange={v => updGroup(i, { extraColors: v ?? 0 })} className={`${boxCls} text-right tabular-nums`} />
        </Lbl>
      </div>
      <div className="space-y-1">
        <span className="text-[11px] text-gray-500">損紙の予備</span>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-700">
          {([["B", "製本"], ["C", "断裁"], ["D", "抜き"], ["E", "表面加工"], ["digi", "デジ"]] as const).map(([k, l]) => (
            <label key={k} className="flex items-center gap-1">
              <input type="checkbox" checked={g.paper.spare[k]} onChange={e => updPaper(i, { spare: { ...g.paper.spare, [k]: e.target.checked } })} />
              {l}
            </label>
          ))}
        </div>
      </div>
      <p className="text-[11px] text-gray-400">用紙の通し数：{fmtN(pr?.passes, 0)}</p>
    </div>
  )
}

export default function EstimateWorkspace(p: Props) {
  const { header: h, body: b, locked, result: r } = p
  const g0 = b.groups[p.sel]

  // Enter で次の欄へ（Shift＋Enter で前の欄）。日本語入力の変換中と、候補つきの欄では動かさない
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return
    const t = e.target as HTMLElement
    if (t.tagName !== "INPUT" || t.getAttribute("list")) return
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("input:not([disabled]):not([type=checkbox]):not([type=date]), select:not([disabled]), textarea:not([disabled])"))
    const k = items.indexOf(t)
    if (k < 0) return
    const next = items[k + (e.shiftKey ? -1 : 1)]
    if (!next) return
    e.preventDefault()
    next.focus()
    if (next instanceof HTMLInputElement) next.select()
  }

  return (
    <div className="flex gap-4 items-start">
      <fieldset disabled={locked} className="flex-1 min-w-0 space-y-2">
        <p className="text-[11px] text-gray-500">
          自動計算は、補助です。
          <span className="mx-1 px-1 border border-amber-400 bg-amber-100 text-amber-900 rounded">黄色の欄</span>
          に入力した値（数量・単価・金額・営業費率など）が、いつも優先されます。空欄の欄には、自動計算の値が、薄い文字で出ています。行をクリックすると、右側にその行の詳細が出ます。Enterで次の欄へ移ります。
        </p>
        <div onKeyDown={onKeyDown} className="space-y-3">
          <datalist id="paper-names">{(p.cat?.paperNames ?? []).map(n => <option key={n} value={n} />)}</datalist>
          <datalist id="proc-labels">{(p.cat?.procLabels ?? []).map(x => <option key={x.label} value={x.label} />)}</datalist>
          <datalist id="plate-labels">{(p.cat?.plateLabels ?? []).map(n => <option key={n} value={n} />)}</datalist>
          <datalist id="other-labels">{TRAY_LABELS.map(n => <option key={n} value={n} />)}</datalist>

          {/* 宛名・No.・日付 */}
          <div className="flex items-end justify-between gap-3 flex-wrap">
            <div className="flex items-end gap-2 flex-wrap">
              <input value={h.customer_name} onChange={e => p.setH("customer_name", e.target.value)} placeholder="宛名（会社名）" autoComplete="off" className="w-80 max-w-full px-1 py-0.5 text-lg bg-transparent border-b border-indigo-900/60 focus:bg-sky-100 focus:outline-none disabled:text-gray-800" />
              <span className="text-sm pb-1">御中</span>
              <input value={h.contact_name} onChange={e => p.setH("contact_name", e.target.value)} placeholder="客先担当者" autoComplete="off" className="w-40 px-1 py-0.5 text-sm bg-transparent border-b border-indigo-900/60 focus:bg-sky-100 focus:outline-none disabled:text-gray-800" />
              <span className="text-sm pb-1">様</span>
            </div>
            <div className="text-sm space-y-1">
              <div className="text-gray-600 text-right">No.　<span className="font-mono italic text-gray-900">{p.estimateNo || "（保存すると採番）"}</span></div>
              <div className="flex items-center justify-end gap-1 text-gray-600">
                Date
                <input type="date" value={h.issue_date} onChange={e => p.setH("issue_date", e.target.value)} className="border border-gray-300 rounded px-1 py-0.5 text-sm bg-white disabled:text-gray-800" />
              </div>
            </div>
          </div>

          {/* 品番・品名・内容／数量・納期・単価・金額 */}
          <div className={`flex border ${LINE} bg-white`}>
            <div className={`w-10 shrink-0 border-r ${LINE} bg-slate-50 flex flex-col items-center justify-center gap-1.5`}>
              {(["新", "旧"] as const).map(k => (
                <button key={k} type="button" title="新譜／旧譜（もう一度押すと「なし」＝営業費なし）" onClick={() => p.setH("new_old_kind", h.new_old_kind === k ? "" : k)} className={`w-6 h-6 rounded-full text-sm border ${h.new_old_kind === k ? "border-red-500 text-red-600 bg-white" : "border-transparent text-gray-400"}`}>{k}</button>
              ))}
            </div>
            <div className={`flex-1 min-w-0 border-r ${LINE} divide-y divide-slate-200`}>
              <HRow label="品番"><Txt value={h.product_code} onChange={v => p.setH("product_code", v)} /></HRow>
              <HRow label="品名"><Txt value={h.title} onChange={v => p.setH("title", v)} /></HRow>
              <HRow label="内容"><AutoTextarea value={h.content} maxLength={500} onChange={v => p.setH("content", v)} /></HRow>
            </div>
            <div className="w-72 shrink-0 divide-y divide-slate-200">
              <HRow label="数量">
                <div className="flex items-center">
                  <div className="flex-1 min-w-0"><Num value={h.main_qty} locked={locked} onChange={v => p.setH("main_qty", v)} /></div>
                  <span className="px-1 text-[11px] text-gray-500 shrink-0">サンプル</span>
                  <div className="w-16 shrink-0"><Num value={h.sample_qty} locked={locked} onChange={v => p.setH("sample_qty", v)} /></div>
                </div>
              </HRow>
              <HRow label="納期">
                <input type="date" value={h.due_date} onChange={e => p.setH("due_date", e.target.value)} className={`${inCls} bg-transparent`} />
              </HRow>
              <HRow label="単価"><Man value={b.manualUnitPrice} auto={r?.unitPrice} d={2} locked={locked} onChange={v => p.setB({ manualUnitPrice: v })} /></HRow>
              <HRow label="金額"><Man value={b.manualAmount} auto={r?.amount} locked={locked} bold onChange={v => p.setB({ manualAmount: v })} /></HRow>
            </div>
          </div>

          {/* 明細の表 */}
          <div className={`border ${LINE} bg-white overflow-x-auto`}>
            <div className="min-w-[760px]">
              <Section label="">
                <div className="grid text-xs text-gray-500 bg-slate-50 text-center" style={{ gridTemplateColumns: COLS }}>
                  {["品名", "判", "斤量", "包単位", "数量", "単価", "金額", ""].map((t, k) => (
                    <div key={k} className={`py-1 border-r ${LINE} last:border-r-0`}>{t}</div>
                  ))}
                </div>
              </Section>

              <Section label="用紙" onAdd={!locked && b.groups.length < MAX_GROUPS ? () => p.setB({ groups: [...b.groups, emptyGroup()] }) : undefined} addLabel="用紙・刷版・印刷の行を追加">
                {b.groups.map((g, i) => {
                  const pr = r?.papers[i]
                  const used = g.paper.name !== ""
                  return (
                    <Row key={i} on={() => p.setSel(i)} selected={p.sel === i}>
                      <C><Txt value={g.paper.name} list="paper-names" onChange={v => p.updPaper(i, { name: v })} /></C>
                      <C><Sel value={g.han} options={HAN} onChange={v => p.updGroup(i, { han: v })} /></C>
                      <C>
                        <div className="flex items-center">
                          <div className="flex-1 min-w-0"><Num value={g.paper.gsm} suffix="kg" locked={locked} onChange={v => p.updPaper(i, { gsm: v })} /></div>
                          <GsmPicker value={g.paper.gsm} locked={locked} onPick={v => p.updPaper(i, { gsm: v })} />
                        </div>
                      </C>
                      <C><Num value={g.paper.packUnit} suffix="枚" locked={locked} onChange={v => p.updPaper(i, { packUnit: v })} /></C>
                      <C><Man value={g.paper.manualQty} auto={used ? pr?.qty : null} locked={locked} onChange={v => p.updPaper(i, { manualQty: v })} /></C>
                      <C><Man value={g.paper.manualPrice} auto={used ? pr?.price : null} d={2} locked={locked} onChange={v => p.updPaper(i, { manualPrice: v })} /></C>
                      <C last><Man value={g.paper.manualAmount} auto={used ? pr?.amount : null} locked={locked} onChange={v => p.updPaper(i, { manualAmount: v })} /></C>
                      <Del onClick={!locked && b.groups.length > 1 ? () => p.setB({ groups: b.groups.filter((_, k) => k !== i) }) : undefined} title="この行（用紙・刷版・印刷）を削除" />
                    </Row>
                  )
                })}
              </Section>

              <Section label="">
                <Row>
                  <C span={4}>
                    <div className="flex items-center">
                      <span className="px-2 text-xs text-gray-500 shrink-0">入稿形態</span>
                      <Txt value={b.stuffLabel} onChange={v => p.setB({ stuffLabel: v })} />
                    </div>
                  </C>
                  <C><Num value={b.stuffQty} locked={locked} onChange={v => p.updStuff({ stuffQty: v })} /></C>
                  <C><Num value={b.stuffPrice} locked={locked} onChange={v => p.updStuff({ stuffPrice: v })} /></C>
                  <C last><Man value={b.stuffManualAmount} auto={b.stuffQty !== null || b.stuffPrice !== null ? r?.stuffAmount : null} locked={locked} onChange={v => p.setB({ stuffManualAmount: v })} /></C>
                  <Del />
                </Row>
              </Section>

              <Section label="製版" onAdd={!locked && b.plateMaking.length < MAX_PLATE_MAKING ? () => p.setB({ plateMaking: [...b.plateMaking, { label: "", color: "", proof: "", qty: 1, units: 1, manualPrice: null, line: b.plateMaking.length + 1 }] }) : undefined}>
                {b.plateMaking.map((l, i) => {
                  const m = r?.plateMaking[i]
                  const used = l.label !== ""
                  return (
                    <Row key={i}>
                      <C><Txt value={l.label} list="plate-labels" onChange={v => p.updPlateMaking(i, { label: v })} /></C>
                      <C><Sel value={l.color} options={COLORS} onChange={v => p.updPlateMaking(i, { color: v })} /></C>
                      <C><Sel value={l.proof} options={PROOFS} onChange={v => p.updPlateMaking(i, { proof: v })} /></C>
                      <C />
                      <C>
                        <div className="flex items-center">
                          <div className="flex-1 min-w-0"><Num value={l.qty} locked={locked} onChange={v => p.updPlateMaking(i, { qty: v })} /></div>
                          <span className="text-xs text-gray-400">×</span>
                          <div className="flex-1 min-w-0"><Num value={l.units} locked={locked} onChange={v => p.updPlateMaking(i, { units: v })} /></div>
                        </div>
                      </C>
                      <C><Man value={l.manualPrice} auto={used ? m?.price : null} d={2} locked={locked} onChange={v => p.updPlateMaking(i, { manualPrice: v })} /></C>
                      <C last><Man value={l.manualAmount} auto={used ? m?.amount : null} locked={locked} onChange={v => p.updPlateMaking(i, { manualAmount: v })} /></C>
                      <Del onClick={!locked ? () => p.setB({ plateMaking: b.plateMaking.filter((_, k) => k !== i) }) : undefined} />
                    </Row>
                  )
                })}
              </Section>

              <Section label="刷版">
                {b.groups.map((g, i) => {
                  const pl = r?.plates[i]
                  const used = g.paper.colors > 0
                  return (
                    <Row key={i} on={() => p.setSel(i)} selected={p.sel === i}>
                      <C><Txt value={g.partName ?? ""} placeholder="部位" onChange={v => p.updGroup(i, { partName: v })} /></C>
                      <C><Num value={g.paper.faces} suffix="面" locked={locked} onChange={v => p.updPaper(i, { faces: v })} /></C>
                      <C>
                        {locked ? (
                          <div className={roCls}>{`${g.colorsFront ?? 0}/${g.colorsBack ?? 0}c`}</div>
                        ) : (
                          <div className="flex items-center">
                            <div className="flex-1 min-w-0"><NumInput value={g.colorsFront ?? null} onChange={v => p.updColors(i, { colorsFront: v })} className={`${numCls} text-center bg-transparent`} /></div>
                            <span className="text-xs text-gray-400">/</span>
                            <div className="flex-1 min-w-0"><NumInput value={g.colorsBack ?? null} onChange={v => p.updColors(i, { colorsBack: v })} className={`${numCls} text-center bg-transparent`} /></div>
                            <span className="pr-1 text-xs text-gray-400">c</span>
                          </div>
                        )}
                      </C>
                      <C />
                      <C>
                        {locked ? (
                          <div className={roCls}>{`${g.paper.colors} × ${fmtN(g.paper.units, 0, 4)}`}</div>
                        ) : (
                          <div className="flex items-center">
                            <span className="pl-1 text-sm tabular-nums text-gray-600 shrink-0">{g.paper.colors} ×</span>
                            <div className="flex-1 min-w-0"><NumInput value={g.paper.units} onChange={v => p.updPaper(i, { units: v })} className={`${numCls} text-right bg-transparent`} /></div>
                          </div>
                        )}
                      </C>
                      <C><Man value={g.manualPlatePrice} auto={used ? pl?.price : null} d={2} locked={locked} onChange={v => p.updGroup(i, { manualPlatePrice: v })} /></C>
                      <C last><Man value={g.manualPlateAmount} auto={used ? pl?.amount : null} locked={locked} onChange={v => p.updGroup(i, { manualPlateAmount: v })} /></C>
                      <Del />
                    </Row>
                  )
                })}
              </Section>

              <Section label="印刷">
                {b.groups.map((g, i) => {
                  const pt = r?.prints[i]
                  const used = g.paper.colors > 0
                  return (
                    <Row key={i} on={() => p.setSel(i)} selected={p.sel === i}>
                      <C><Sel value={g.printKind} options={PRINT_KINDS} onChange={v => p.updGroup(i, { printKind: v })} /></C>
                      <C />
                      <C />
                      <C><Man value={g.manualPrintPasses} auto={used ? pt?.passesUsed : null} suffix="通" locked={locked} onChange={v => p.updGroup(i, { manualPrintPasses: v })} /></C>
                      <C><div className={`${roCls} text-gray-600`}>{`${g.paper.colors} × ${fmtN(g.paper.units, 0, 4)}`}</div></C>
                      <C><Man value={g.manualPrintPrice} auto={used ? pt?.unitPrice : null} d={2} locked={locked} onChange={v => p.updGroup(i, { manualPrintPrice: v })} /></C>
                      <C last><Man value={g.manualPrintAmount} auto={used ? pt?.amount : null} locked={locked} onChange={v => p.updGroup(i, { manualPrintAmount: v })} /></C>
                      <Del />
                    </Row>
                  )
                })}
              </Section>

              <Section label="加工" onAdd={!locked && b.proc.length < MAX_PROC ? () => p.setB({ proc: [...b.proc, { label: "", basis: "個", manualQty: null, manualPrice: null }] }) : undefined}>
                {b.proc.map((l, i) => {
                  const q = r?.proc[i]
                  const used = l.label !== ""
                  return (
                    <Row key={i}>
                      <C span={3}><Txt value={l.label} list="proc-labels" onChange={v => p.updProc(i, { label: v })} /></C>
                      <C><Sel value={l.basis} options={BASIS} onChange={v => p.updProc(i, { basis: v })} /></C>
                      <C><Man value={l.manualQty} auto={used ? q?.qty : null} locked={locked} onChange={v => p.updProc(i, { manualQty: v })} /></C>
                      <C><Man value={l.manualPrice} auto={used ? q?.price : null} d={2} locked={locked} onChange={v => p.updProc(i, { manualPrice: v })} /></C>
                      <C last><Man value={l.manualAmount} auto={used ? q?.amount : null} locked={locked} onChange={v => p.updProc(i, { manualAmount: v })} /></C>
                      <Del onClick={!locked ? () => p.setB({ proc: b.proc.filter((_, k) => k !== i) }) : undefined} />
                    </Row>
                  )
                })}
              </Section>

              <Section label="">
                <Row>
                  <C span={6}><div className="h-8 leading-8 text-center text-sm" style={{ letterSpacing: "0.5em" }}>小計</div></C>
                  <C last><Man value={b.manualSubtotal} auto={r?.subtotal} locked={locked} onChange={v => p.setB({ manualSubtotal: v })} /></C>
                  <Del />
                </Row>
                <Row>
                  <C span={4}><div className="h-8 leading-8 text-center text-sm" style={{ letterSpacing: "0.5em" }}>営業費</div></C>
                  <C>
                    <Man
                      value={h.sales_rate_override === null ? null : Number((h.sales_rate_override * 100).toFixed(4))}
                      auto={r?.salesRate != null ? r.salesRate * 100 : null}
                      d={0}
                      maxD={2}
                      suffix="%"
                      locked={locked}
                      onChange={v => p.setH("sales_rate_override", v === null ? null : v / 100)}
                    />
                  </C>
                  <C />
                  <C last><Man value={b.manualSalesCost} auto={r?.salesCost} locked={locked} onChange={v => p.setB({ manualSalesCost: v })} /></C>
                  <Del />
                </Row>
                <Row>
                  <C span={6}><div className="h-8 leading-8 text-center text-sm" style={{ letterSpacing: "0.5em" }}>合計</div></C>
                  <C last><div className={roCls}>{r ? fmtN(r.total - r.otherTotal) : ""}</div></C>
                  <Del />
                </Row>
              </Section>

              <Section label="諸経費" onAdd={!locked && b.others.length < MAX_OTHERS ? () => p.setB({ others: [...b.others, { label: "", manualQty: null, manualPrice: null }] }) : undefined}>
                {b.others.map((l, i) => {
                  const o = r?.others[i]
                  const used = l.label !== ""
                  return (
                    <Row key={i}>
                      <C span={4}><Txt value={l.label} list="other-labels" onChange={v => p.updOther(i, { label: v })} /></C>
                      <C><Man value={l.manualQty} auto={used ? o?.qty : null} locked={locked} onChange={v => p.updOther(i, { manualQty: v })} /></C>
                      <C><Man value={l.manualPrice} auto={used ? o?.price : null} d={2} locked={locked} onChange={v => p.updOther(i, { manualPrice: v })} /></C>
                      <C last><Man value={l.manualAmount} auto={used ? o?.amount : null} locked={locked} onChange={v => p.updOther(i, { manualAmount: v })} /></C>
                      <Del onClick={!locked ? () => p.setB({ others: b.others.filter((_, k) => k !== i) }) : undefined} />
                    </Row>
                  )
                })}
              </Section>

              <Section label="">
                <Row>
                  <C span={6}><div className="h-9 leading-9 text-center text-sm font-bold" style={{ letterSpacing: "0.5em" }}>総合計</div></C>
                  <C last><Man value={b.manualTotal} auto={r?.total} bold locked={locked} onChange={v => p.setB({ manualTotal: v })} /></C>
                  <Del />
                </Row>
              </Section>
            </div>
          </div>

          <p className="text-[11px] text-gray-400">本見積りには、消費税は含まれておりません。当見積書の有効期限は、ご提出日より３ヶ月とさせて頂きます。</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <FootField label="納入先" value={h.delivery_to} onChange={v => p.setH("delivery_to", v)} />
            <FootField label="梱包形態" value={h.packing} onChange={v => p.setH("packing", v)} />
            <FootField label="備考" value={h.remarks} onChange={v => p.setH("remarks", v)} />
          </div>
        </div>
      </fieldset>

      {p.paper && <div className="w-[44%] shrink-0 sticky top-4 max-h-[calc(100vh-2rem)] overflow-auto">{p.paper}</div>}

      <aside className="w-72 shrink-0 sticky top-4 max-h-[calc(100vh-2rem)] overflow-auto space-y-3 text-sm">
        <fieldset disabled={locked} className="space-y-3">
          <section className={panel}>
            <Lbl text="参照基準">
              <select value={p.standardId} onChange={e => p.changeStandard(e.target.value)} className={boxCls}>
                {p.standards.filter(s => s.is_archived === false || s.id === p.standardId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Lbl>
            <p className="text-[11px] text-gray-400">オーダー数（本番数＋見本数）：{fmtN(p.order, 0, 4)}{p.rateHint ? `　営業費率の基準：${p.rateHint}` : ""}</p>
          </section>

          {g0 && (
            <section className={panel}>
              <GroupDetail g={g0} i={p.sel} result={r} updGroup={p.updGroup} updPaper={p.updPaper} />
            </section>
          )}

          {p.hasDigipak && (
            <section className={panel}>
              <h2 className="text-xs font-bold text-gray-700">DVデジ 加工単価の条件</h2>
              <Lbl text="デジパックの面数">
                <select value={b.dvFaces} onChange={e => p.setB({ dvFaces: e.target.value })} className={boxCls}>
                  {DV_FACES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Lbl>
              <Lbl text="ポケット">
                <select value={b.dvPocket} onChange={e => p.setB({ dvPocket: e.target.value })} className={boxCls}>
                  <option value="無し">無し</option>
                  <option value="有り">有り</option>
                </select>
              </Lbl>
            </section>
          )}

          <section className={panel}>
            <Lbl text="メモ（社内用）">
              <textarea value={h.memo} onChange={e => p.setH("memo", e.target.value)} rows={5} className={boxCls} />
            </Lbl>
          </section>
        </fieldset>

        <section className={panel}>
          <h2 className="text-xs font-bold text-gray-700">内訳</h2>
          <div className="flex justify-between text-xs"><span className="text-gray-500">用紙</span><span className="tabular-nums">{fmtN(r?.paperTotal)}</span></div>
          <div className="flex justify-between text-xs"><span className="text-gray-500">製版</span><span className="tabular-nums">{fmtN(r?.plateMakingTotal)}</span></div>
          <div className="flex justify-between text-xs"><span className="text-gray-500">加工他</span><span className="tabular-nums">{fmtN(r?.otherTotal)}</span></div>
        </section>
      </aside>
    </div>
  )
}