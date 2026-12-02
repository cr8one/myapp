"use client"
import { useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import type { EstimateResult } from "@/lib/estimate/estimate"
import type { EstimateBody, EstimateHeader } from "@/lib/estimate/form-types"

// 見積書の紙面イメージ（表示のみ。PDFは作らない）。画面の幅に合わせて拡大縮小する
type Props = {
  estimateNo: string
  confirmed: boolean
  header: EstimateHeader
  body: EstimateBody
  result: EstimateResult | null
}
type Cell = { v?: ReactNode; span?: number; align?: "left" | "center" | "right" }

const NAVY = "#1f2a6b"
const LINE = `1px solid ${NAVY}`
const THIN = "1px solid #c9cdea"
const COLS = "38mm 19mm 22mm 19mm 25mm 22mm 1fr"
const ALIGN = ["left", "center", "right", "center", "right", "right", "right"] as const
const BLANK: Cell[] = [{}, {}, {}, {}, {}, {}, {}]
const HEAD: Cell[] = ["品名", "判", "斤量", "包単位", "数量", "単価", "金額"].map(v => ({ v, align: "center" as const }))

const num = (v: number | null | undefined, d = 0) =>
  v === null || v === undefined ? "" : v.toLocaleString("ja-JP", { minimumFractionDigits: d, maximumFractionDigits: d })
const ymd = (s: string) => s.replace(/-/g, "/")

// 1行（品名・判・斤量・包単位・数量・単価・金額の7列。span で列をまとめる）
function Row({ cells }: { cells: Cell[] }) {
  let col = 0
  return (
    <div style={{ display: "grid", gridTemplateColumns: COLS, borderBottom: THIN, fontSize: "3.2mm" }}>
      {cells.map((c, i) => {
        const span = c.span ?? 1
        const align = c.align ?? ALIGN[col] ?? "right"
        col += span
        return (
          <div key={i} style={{ gridColumn: `span ${span}`, textAlign: align, padding: "0 1.2mm", minHeight: "6.4mm", lineHeight: "6.4mm", whiteSpace: "nowrap", overflow: "hidden", borderRight: col >= 7 ? undefined : THIN }}>
            {c.v}
          </div>
        )
      })}
    </div>
  )
}

// 左端に縦書きの見出し（用紙・製版・刷版など）がある区画
function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", borderBottom: LINE }}>
      <div style={{ width: "8mm", flexShrink: 0, borderRight: LINE, display: "flex", alignItems: "center", justifyContent: "center", writingMode: "vertical-rl", fontSize: "3.4mm", letterSpacing: "2.5mm" }}>{label}</div>
      <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
    </div>
  )
}

// 小計・営業費・合計・総合計（右端が金額の列）
function SumRow({ label, mid, value, strong }: { label: string; mid?: string; value: string; strong?: boolean }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "106mm 25mm 22mm 1fr", borderBottom: LINE, fontSize: strong ? "4mm" : "3.4mm", fontWeight: strong ? "bold" : undefined, lineHeight: "7mm" }}>
      <div style={{ textAlign: "center", letterSpacing: "4mm" }}>{label}</div>
      <div style={{ textAlign: "right", padding: "0 1.2mm" }}>{mid}</div>
      <div />
      <div style={{ textAlign: "right", padding: "0 1.2mm" }}>{value}</div>
    </div>
  )
}

export default function EstimatePaper({ estimateNo, confirmed, header: h, body: b, result: r }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const paperRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [height, setHeight] = useState<number | undefined>(undefined)

  useEffect(() => {
    const wrap = wrapRef.current
    const paper = paperRef.current
    if (!wrap || !paper) return
    const update = () => {
      if (paper.offsetWidth === 0) return
      const s = Math.min(1.5, wrap.clientWidth / paper.offsetWidth)
      setScale(s)
      setHeight(paper.offsetHeight * s)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(wrap)
    ro.observe(paper)
    return () => ro.disconnect()
  }, [])

  // 行の番号の一覧（空の行を、最低 min 行は出す）
  const idx = (len: number, min = 2) => Array.from({ length: Math.max(min, len) }, (_, i) => i)
  const side: [string, string, string][] = [
    ["数量", `${num(h.main_qty)}${h.sample_qty ? `（サンプル ${num(h.sample_qty)}）` : ""}`, "3.6mm"],
    ["納期", ymd(h.due_date), "3.6mm"],
    ["単価", num(r?.unitPrice, 2), "6mm"],
    ["金額", num(r?.amount), "6.5mm"],
  ]

  return (
    <div ref={wrapRef} style={{ width: "100%" }}>
      <div style={{ height }}>
        <div ref={paperRef} style={{ width: "210mm", background: "#fff", padding: "10mm 12mm", fontFamily: "sans-serif", color: "#111", boxShadow: "0 0 8px rgba(0,0,0,0.15)", transform: `scale(${scale})`, transformOrigin: "top left" }}>
          <div style={{ fontSize: "3.4mm" }}>{confirmed ? "☑" : "☐"} 確定</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            <div style={{ fontSize: "7mm", fontWeight: "bold", letterSpacing: "6mm", color: NAVY, borderBottom: LINE, margin: "0 0 0 14mm", padding: "0 3mm" }}>見積書</div>
            <div style={{ textAlign: "right", fontSize: "3.4mm", fontStyle: "italic" }}>
              <div>No.　{estimateNo || "（保存すると採番）"}</div>
              <div>Date　{ymd(h.issue_date)}</div>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", margin: "3mm 0" }}>
            <div style={{ width: "95mm" }}>
              <div style={{ fontSize: "4.6mm", borderBottom: LINE, paddingBottom: "1mm", minHeight: "7mm" }}>
                {h.customer_name}
                <span style={{ float: "right", fontSize: "4mm" }}>御中</span>
              </div>
              {h.contact_name && <div style={{ fontSize: "3mm" }}>{h.contact_name} 様</div>}
              <div style={{ fontSize: "3mm", marginTop: "3mm" }}>下記の通りお見積り申し上げます。</div>
            </div>
            <div style={{ fontSize: "2.6mm", textAlign: "right", lineHeight: 1.5 }}>
              <div style={{ fontSize: "4.4mm", fontWeight: "bold" }}>株式会社ジャパン・スリーブ</div>
              <div>〒130-0026 東京都墨田区両国3-21-11</div>
              <div>Tel 03-5625-2154 / Fax 03-3634-0677</div>
            </div>
          </div>
          <div style={{ display: "flex", border: LINE }}>
            <div style={{ width: "8mm", flexShrink: 0, borderRight: LINE, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1mm", fontSize: "3.4mm" }}>
              {["新", "旧"].map(k => (
                <span key={k} style={{ width: "5mm", height: "5mm", lineHeight: "5mm", textAlign: "center", borderRadius: "50%", border: h.new_old_kind === k ? "1px solid #c00" : "1px solid transparent", color: h.new_old_kind === k ? "#c00" : "#999" }}>{k}</span>
              ))}
            </div>
            <div style={{ flex: 1, minWidth: 0, borderRight: LINE }}>
              <div style={{ display: "flex", alignItems: "center", gap: "2mm", minHeight: "10mm", padding: "0 2mm", borderBottom: THIN }}>
                <span style={{ fontSize: "2.8mm", color: "#555" }}>品名</span>
                <span style={{ fontSize: "4.2mm" }}>{h.product_code}</span>
                <span style={{ fontSize: "3.6mm" }}>{h.title}</span>
              </div>
              <div style={{ minHeight: "9mm", padding: "1mm 2mm", fontSize: "3.2mm", whiteSpace: "pre-wrap" }}>
                <span style={{ fontSize: "2.8mm", color: "#555", marginRight: "2mm" }}>内容</span>
                {h.content}
              </div>
            </div>
            <div style={{ width: "62mm", flexShrink: 0 }}>
              {side.map(([l, v, fs]) => (
                <div key={l} style={{ display: "grid", gridTemplateColumns: "10mm 1fr", alignItems: "center", minHeight: "7mm", borderBottom: THIN }}>
                  <span style={{ fontSize: "2.8mm", color: "#555", textAlign: "center" }}>{l}</span>
                  <span style={{ fontSize: fs, textAlign: "right", padding: "0 1.5mm" }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ borderLeft: LINE, borderRight: LINE }}>
            <Section label=""><Row cells={HEAD} /></Section>
            <Section label="用紙">
              {idx(b.groups.length).map(i => {
                const g = b.groups[i]
                if (!g) return <Row key={i} cells={BLANK} />
                const p = r?.papers[i]
                const u = g.paper.name !== ""
                return (
                  <Row key={i} cells={[
                    { v: g.paper.name }, { v: g.han },
                    { v: g.paper.gsm != null ? `${num(g.paper.gsm)}kg` : "" },
                    { v: g.paper.packUnit != null ? `${num(g.paper.packUnit)} 枚` : "" },
                    { v: u ? num(p?.qty) : "" }, { v: u ? num(p?.price, 2) : "" }, { v: u ? num(p?.amount) : "" },
                  ]} />
                )
              })}
            </Section>
            <Section label="">
              <Row cells={[{ v: `入稿形態　${b.stuffLabel}`, span: 4 }, { v: num(b.stuffQty) }, { v: num(b.stuffPrice, 2) }, { v: b.stuffQty || b.stuffManualAmount ? num(r?.stuffAmount) : "" }]} />
            </Section>
            <Section label="製版">
              {idx(b.plateMaking.length).map(i => {
                const l = b.plateMaking[i]
                if (!l) return <Row key={i} cells={BLANK} />
                const m = r?.plateMaking[i]
                const u = l.label !== ""
                return (
                  <Row key={i} cells={[
                    { v: [l.label, l.color, l.proof].filter(Boolean).join(" "), span: 3 }, {},
                    { v: u ? `${num(l.qty)} × ${num(l.units)}` : "" }, { v: u ? num(m?.price, 2) : "" }, { v: u ? num(m?.amount) : "" },
                  ]} />
                )
              })}
            </Section>
            <Section label="刷版">
              {idx(b.groups.length).map(i => {
                const g = b.groups[i]
                if (!g) return <Row key={i} cells={BLANK} />
                const p = r?.plates[i]
                const u = g.paper.colors > 0
                return (
                  <Row key={i} cells={[
                    { v: g.partName ?? "" }, { v: g.paper.faces != null ? `${num(g.paper.faces)}面` : "" },
                    { v: u ? `${num(g.colorsFront ?? 0)}/${num(g.colorsBack ?? 0)}c` : "" }, {},
                    { v: u ? `${num(g.paper.colors)} × ${num(g.paper.units)}` : "" }, { v: u ? num(p?.price, 2) : "" }, { v: u ? num(p?.amount) : "" },
                  ]} />
                )
              })}
            </Section>
            <Section label="印刷">
              {idx(b.groups.length).map(i => {
                const g = b.groups[i]
                if (!g) return <Row key={i} cells={BLANK} />
                const p = r?.prints[i]
                const u = g.paper.colors > 0
                return (
                  <Row key={i} cells={[
                    { v: u ? g.printKind || "薄紙印刷" : "" }, {}, {},
                    { v: u && p?.passesUsed != null ? `${num(p.passesUsed)} 通` : "" },
                    { v: u ? `${num(g.paper.colors)} × ${num(g.paper.units)}` : "" }, { v: u ? num(p?.unitPrice, 2) : "" }, { v: u ? num(p?.amount) : "" },
                  ]} />
                )
              })}
            </Section>
            <Section label="加工">
              {idx(b.proc.length, 3).map(i => {
                const l = b.proc[i]
                if (!l) return <Row key={i} cells={BLANK} />
                const q = r?.proc[i]
                const u = l.label !== ""
                return (
                  <Row key={i} cells={[
                    { v: l.label, span: 3 }, { v: u ? l.basis : "", align: "center" },
                    { v: u ? num(q?.qty) : "" }, { v: u ? num(q?.price, 2) : "" }, { v: u ? num(q?.amount) : "" },
                  ]} />
                )
              })}
            </Section>
            <SumRow label="小計" value={num(r?.subtotal)} />
            <SumRow label="営業費" mid={r?.salesRate != null ? `${Math.round(r.salesRate * 1000) / 10}%` : ""} value={num(r?.salesCost)} />
            <SumRow label="合計" value={r ? num(r.total - r.otherTotal) : ""} />
            <Section label="諸経費">
              {idx(b.others.length).map(i => {
                const l = b.others[i]
                if (!l) return <Row key={i} cells={BLANK} />
                const o = r?.others[i]
                return (
                  <Row key={i} cells={[
                    { v: l.label, span: 3 }, {},
                    { v: l.label !== "" ? num(o?.qty) : "" }, { v: l.label !== "" ? num(o?.price, 2) : "" }, { v: l.label !== "" ? num(o?.amount) : "" },
                  ]} />
                )
              })}
            </Section>
            <SumRow label="総合計" value={num(r?.total)} strong />
          </div>
          <div style={{ marginTop: "1mm", fontSize: "2.8mm" }}>本見積りには、消費税は含まれておりません。　当見積書の有効期限は、ご提出日より３ヶ月とさせて頂きます。</div>
          <div style={{ display: "flex", border: LINE, marginTop: "1mm", minHeight: "14mm", fontSize: "3mm" }}>
            <div style={{ flex: 1, borderRight: LINE }}>
              <div style={{ borderBottom: THIN, padding: "0 2mm", lineHeight: "7mm" }}><span style={{ fontSize: "2.8mm", color: "#555", marginRight: "3mm" }}>納入先</span>{h.delivery_to}</div>
              <div style={{ padding: "0 2mm", lineHeight: "7mm" }}><span style={{ fontSize: "2.8mm", color: "#555", marginRight: "3mm" }}>梱包形態</span>{h.packing}</div>
            </div>
            <div style={{ flex: 1, borderRight: LINE, padding: "1mm 2mm" }}><span style={{ fontSize: "2.8mm", color: "#555", marginRight: "3mm" }}>備考</span>{h.remarks}</div>
            {["起票", "確認"].map(t => (
              <div key={t} style={{ width: "14mm", borderRight: t === "起票" ? LINE : undefined, textAlign: "center", fontSize: "2.6mm", color: "#555" }}>{t}</div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}