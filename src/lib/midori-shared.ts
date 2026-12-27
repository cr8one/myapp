// みどり会：サーバーと画面（"use client"）の両方で使う部品。prisma を import しないこと

export type MidoriPeriod = "before" | "open" | "closed"

// 投票期間のどこにいるか。開始の時刻ちょうどから受け付け、締切の時刻ちょうどで締める
export function periodOf(start: Date | string, end: Date | string, now: Date = new Date()): MidoriPeriod {
  const t = now.getTime()
  if (t < new Date(start).getTime()) return "before"
  if (t >= new Date(end).getTime()) return "closed"
  return "open"
}

const JST_OFFSET_MS = 9 * 60 * 60 * 1000

// 入力欄（datetime-local）の "yyyy-mm-ddTHH:mm" を JST として Date にする。形式が違えば null
export function jstInputToDate(s: unknown): Date | null {
  if (typeof s !== "string") return null
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s)
  if (!m) return null
  const [, y, mo, d, h, mi] = m.map(Number)
  const utc = Date.UTC(y, mo - 1, d, h, mi) - JST_OFFSET_MS
  const date = new Date(utc)
  if (Number.isNaN(date.getTime())) return null
  // 13月・32日のような、繰り上がってしまう値は受け付けない
  return toJstInput(date) === s ? date : null
}

// Date を JST の "yyyy-mm-ddTHH:mm"（入力欄の値）にする
export function toJstInput(date: Date | string): string {
  return new Date(new Date(date).getTime() + JST_OFFSET_MS).toISOString().slice(0, 16)
}

// Date を JST の "yyyy/mm/dd HH:mm"（表示用）にする
export function formatJst(date: Date | string): string {
  return toJstInput(date).replace("T", " ").replace(/-/g, "/")
}
