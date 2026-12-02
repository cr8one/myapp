"use client"
import { useEffect, useRef, useState } from "react"

// 斤量の値の一覧。変わったときは、ここだけを直す（null は区切りの空行）
export const GSM_OPTIONS: (number | null)[] = [
  135, 110, 90, 73, 70, 55,
  null,
  93.5, 76.5, 62.5,
  null,
  86.5, 70.5, 57.5, 44.5,
  null,
  32.5, 28, 22,
]

const POP_H = 320

// 斤量の入力欄の横に置く「▼」ボタン。押すと一覧が開き、選ぶと値が入る（数値の自由入力はそのまま）
export function GsmPicker({ value, onPick, locked }: { value: number | null; onPick: (v: number) => void; locked: boolean }) {
  const btnRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const open = pos !== null

  useEffect(() => {
    if (!open) return
    const onScroll = (e: Event) => {
      if (popRef.current && e.target instanceof Node && popRef.current.contains(e.target)) return
      setPos(null)
    }
    const onResize = () => setPos(null)
    window.addEventListener("scroll", onScroll, true)
    window.addEventListener("resize", onResize)
    return () => {
      window.removeEventListener("scroll", onScroll, true)
      window.removeEventListener("resize", onResize)
    }
  }, [open])

  const openList = () => {
    const el = btnRef.current
    if (el === null) return
    const r = el.getBoundingClientRect()
    const below = window.innerHeight - r.bottom
    const top = below < POP_H + 10 && r.top > below ? Math.max(8, r.top - POP_H - 2) : r.bottom + 2
    setPos({ left: Math.max(8, Math.min(r.right - 96, window.innerWidth - 104)), top })
  }

  if (locked) return null
  return (
    <>
      <button ref={btnRef} type="button" tabIndex={-1} title="斤量の一覧から選ぶ" onClick={openList} className="px-1 h-8 text-[10px] text-gray-400 hover:text-gray-800 shrink-0">▼</button>
      {pos !== null && (
        <>
          <div className="fixed inset-0 z-40" onMouseDown={() => setPos(null)} />
          <div ref={popRef} className="fixed z-50 w-24 overflow-auto bg-white border border-gray-300 rounded shadow-lg py-1" style={{ left: pos.left, top: pos.top, maxHeight: POP_H }}>
            {GSM_OPTIONS.map((v, k) =>
              v === null ? (
                <div key={k} className="my-1 border-t border-gray-200" />
              ) : (
                <button
                  key={k}
                  type="button"
                  onClick={() => { onPick(v); setPos(null) }}
                  className={`block w-full px-3 py-1 text-sm text-right tabular-nums hover:bg-sky-100 ${v === value ? "bg-amber-50 font-bold" : ""}`}
                >
                  {v}
                </button>
              )
            )}
          </div>
        </>
      )}
    </>
  )
}

// 入力に合わせて高さが伸びる、複数行の入力欄（改行できる）
export function AutoTextarea({ value, onChange, maxLength }: { value: string; onChange: (v: string) => void; maxLength?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (el === null) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={2}
      value={value}
      maxLength={maxLength}
      autoComplete="off"
      onChange={e => onChange(e.target.value)}
      className="block w-full min-h-[3rem] px-1.5 py-1 text-sm leading-5 resize-none bg-transparent focus:bg-sky-100 focus:outline-none disabled:text-gray-800"
    />
  )
}