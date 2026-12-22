"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Gift, Printer } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { LotteryData, LotteryPrize, LotteryTicket } from "@/lib/midori-lottery"

const TICKETS_PER_SHEET = 8 // A4 1枚に2列×4段

const chunk = <T,>(list: T[], size: number): T[][] => {
  const out: T[][] = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

// 抽選表の行：くじを人ごとにまとめて、票数を数える（くじはくじ番号順に並んでいる）
function votersOf(tickets: LotteryTicket[]): { lottery_no: number | null; name: string; votes: number }[] {
  const rows: { lottery_no: number | null; name: string; votes: number }[] = []
  for (const t of tickets) {
    const last = rows[rows.length - 1]
    if (last && last.lottery_no === t.lottery_no && last.name === t.name) last.votes++
    else rows.push({ lottery_no: t.lottery_no, name: t.name, votes: 1 })
  }
  return rows
}

const lotteryLabel = (no: number | null) => (no === null ? "-" : String(no))

// 印刷のときだけ効く。このページを開いているあいだだけ読み込まれるので、ほかの画面の印刷には影響しない
const PRINT_CSS = `
  .lottery-sheet {
    width: 210mm; min-height: 297mm; padding: 10mm; box-sizing: border-box;
    background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.15); margin: 0 auto 24px;
  }
  .lottery-tickets {
    height: 277mm; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(4, 1fr);
    border-top: 1px dashed #9ca3af; border-left: 1px dashed #9ca3af;
  }
  .lottery-ticket { border-right: 1px dashed #9ca3af; border-bottom: 1px dashed #9ca3af; }
  @media print {
    @page { size: A4; margin: 10mm; }
    html, body, body > div { background: #fff !important; }
    header, aside, .midori-no-print { display: none !important; }
    main { padding: 0 !important; overflow: visible !important; }
    .lottery-preview { overflow: visible !important; }
    .lottery-sheet {
      width: auto; min-height: 0; padding: 0; margin: 0; box-shadow: none;
      break-after: page; page-break-after: always;
    }
    .lottery-sheet:last-child { break-after: auto; page-break-after: auto; }
    .lottery-table tr { break-inside: avoid; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
`

function LotteryTableSheet({ prize }: { prize: LotteryPrize }) {
  const voters = votersOf(prize.tickets)
  return (
    <section className="lottery-sheet">
      <p className="text-sm text-gray-500">抽選表</p>
      <h2 className="text-2xl font-bold mt-1 break-words">
        <span className="font-mono mr-2">No.{prize.prize_no}</span>{prize.name}
      </h2>
      <p className="mt-2 text-lg">票の合計：<span className="font-bold">{prize.vote_total}</span>票（{voters.length}人）</p>
      {voters.length === 0 ? (
        <p className="mt-6 text-gray-500">この景品への投票はありません。</p>
      ) : (
        <table className="lottery-table w-full table-fixed text-sm mt-4 border-collapse">
          <colgroup><col className="w-28" /><col /><col className="w-24" /></colgroup>
          <thead>
            <tr className="border-b-2 border-gray-400">
              <th className="px-2 py-1.5 text-left font-medium">くじ番号</th>
              <th className="px-2 py-1.5 text-left font-medium">名前</th>
              <th className="px-2 py-1.5 text-right font-medium">票数</th>
            </tr>
          </thead>
          <tbody>
            {voters.map((v, i) => (
              <tr key={i} className="border-b border-gray-200">
                <td className="px-2 py-1.5 font-mono font-bold">{lotteryLabel(v.lottery_no)}</td>
                <td className="px-2 py-1.5 truncate">{v.name}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{v.votes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function TicketSheet({ prize, tickets }: { prize: LotteryPrize; tickets: LotteryTicket[] }) {
  return (
    <section className="lottery-sheet">
      <div className="lottery-tickets">
        {Array.from({ length: TICKETS_PER_SHEET }, (_, i) => tickets[i] ?? null).map((t, i) => (
          <div key={i} className="lottery-ticket flex flex-col items-center justify-center p-4 text-center overflow-hidden">
            {t && (
              <>
                <p className="text-sm text-gray-600 w-full truncate">
                  <span className="font-mono mr-1">No.{prize.prize_no}</span>{prize.name}
                </p>
                <p className="text-6xl font-bold font-mono my-3 leading-none">{lotteryLabel(t.lottery_no)}</p>
                <p className="text-lg w-full truncate">{t.name}</p>
              </>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

export default function MidoriPrintPage() {
  const [data, setData] = useState<LotteryData | null>(null)
  const [fetching, setFetching] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    (async () => {
      const sample = new URLSearchParams(window.location.search).get("sample") === "1"
      const res = await fetch(`/api/midori/admin/lottery${sample ? "?sample=1" : ""}`)
      const d = await res.json().catch(() => ({}))
      if (!res.ok) setError(d.error ?? "読み込みに失敗しました")
      else setData(d as LotteryData)
      setFetching(false)
    })()
  }, [])

  const header = (
    <div className="midori-no-print flex flex-wrap items-center justify-between gap-2 mb-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Gift className="w-6 h-6 text-green-600" />みどり会 くじ印刷</h1>
      <div className="flex gap-2">
        <Link href="/dashboard/midori/prizes"><Button variant="outline" size="sm">景品管理</Button></Link>
        <Link href="/dashboard/midori/members"><Button variant="outline" size="sm">会員一覧</Button></Link>
        <Link href="/dashboard/midori/report"><Button variant="outline" size="sm">集計</Button></Link>
        {data && data.prizes.length > 0 && (
          <Button size="sm" onClick={() => window.print()} className="flex items-center gap-1.5">
            <Printer className="w-4 h-4" />印刷
          </Button>
        )}
      </div>
    </div>
  )

  const totalTickets = data?.prizes.reduce((s, p) => s + p.vote_total, 0) ?? 0
  const totalSheets = data?.prizes.reduce((s, p) => s + 1 + Math.ceil(p.vote_total / TICKETS_PER_SHEET), 0) ?? 0

  return (
    <div>
      <style>{PRINT_CSS}</style>
      {header}
      {fetching ? (
        <p className="animate-pulse text-gray-500">読み込み中...</p>
      ) : error ? (
        <p className="text-red-600">{error}</p>
      ) : !data ? null : (
        <>
          <div className="midori-no-print mb-6">
            {data.sample && (
              <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800">
                サンプル表示中（ダミーのデータです。実際の投票とは関係ありません）
              </div>
            )}
            {data.event && <p className="text-sm text-gray-600 mb-1">{data.event.title}</p>}
            {data.event && (
              <p className="text-sm text-gray-600">
                景品 <span className="font-bold text-gray-800">{data.prizes.length}</span>件、
                くじ <span className="font-bold text-gray-800">{totalTickets}</span>枚、
                A4 <span className="font-bold text-gray-800">{totalSheets}</span>ページ（抽選表が長い景品は、ページが増えます）
              </p>
            )}
          </div>
          {!data.event ? (
            <p className="text-gray-500 text-sm">今年の投票は、まだ設定されていません。</p>
          ) : data.prizes.length === 0 ? (
            <p className="text-gray-500 text-sm">景品が登録されていません。</p>
          ) : (
            <div className="lottery-preview overflow-x-auto">
              {data.prizes.flatMap((p) => [
                <LotteryTableSheet key={`${p.prize_no}-table`} prize={p} />,
                ...chunk(p.tickets, TICKETS_PER_SHEET).map((tickets, i) => (
                  <TicketSheet key={`${p.prize_no}-tickets-${i}`} prize={p} tickets={tickets} />
                )),
              ])}
            </div>
          )}
        </>
      )}
    </div>
  )
}
