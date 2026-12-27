"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Gift } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatJst } from "@/lib/midori-shared"

type Member = {
  id: string; name: string; furigana: string; department: string | null; is_member: boolean
  lottery_no: number | null; entry_at: string | null; vote_count: number
}
type Data = {
  event: { id: string; year: number; title: string; votes_per_user: number } | null
  members: Member[]
  stats: { member_count: number; entry_count: number; voted_member_count: number; total_votes: number }
}

export default function MidoriMembersPage() {
  const [data, setData] = useState<Data | null>(null)
  const [fetching, setFetching] = useState(true)
  const [error, setError] = useState("")
  const [query, setQuery] = useState("")

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/midori/admin/members")
      const d = await res.json().catch(() => ({}))
      if (!res.ok) setError(d.error ?? "読み込みに失敗しました")
      else setData(d as Data)
      setFetching(false)
    })()
  }, [])

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Gift className="w-6 h-6 text-green-600" />みどり会 会員一覧</h1>
      <div className="flex gap-2">
        <Link href="/dashboard/midori"><Button variant="outline" size="sm">投票画面</Button></Link>
        <Link href="/dashboard/midori/prizes"><Button variant="outline" size="sm">景品管理</Button></Link>
        <Link href="/dashboard/midori/print"><Button variant="outline" size="sm">くじ印刷</Button></Link>
        <Link href="/dashboard/midori/report"><Button variant="outline" size="sm">集計</Button></Link>
      </div>
    </div>
  )

  const q = query.trim().toLowerCase()
  const rows = (data?.members ?? []).filter(m =>
    !q || m.name.toLowerCase().includes(q) || m.furigana.toLowerCase().includes(q) ||
    (m.department ?? "").toLowerCase().includes(q) || (m.lottery_no !== null && String(m.lottery_no) === q),
  )
  const s = data?.stats
  const rate = s && s.member_count > 0 ? Math.round((s.voted_member_count / s.member_count) * 1000) / 10 : 0

  return (
    <div>
      {header}
      {fetching ? (
        <p className="animate-pulse text-gray-500">読み込み中...</p>
      ) : error ? (
        <p className="text-red-600">{error}</p>
      ) : !data ? null : (
        <>
          {data.event && <p className="text-sm text-gray-600 mb-2">{data.event.title}</p>}
          {s && (
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600 mb-4">
              <span>会員 <span className="font-bold text-gray-800">{s.member_count}</span>人</span>
              <span>エントリー <span className="font-bold text-gray-800">{s.entry_count}</span>人</span>
              <span>投票率 <span className="font-bold text-gray-800">{rate}%</span>（{s.voted_member_count}人）</span>
              <span>総票数 <span className="font-bold text-gray-800">{s.total_votes}</span>票</span>
            </div>
          )}
          <div className="mb-4 max-w-md">
            <Input placeholder="名前・ふりがな・部署・くじ番号で検索..." autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          {rows.length === 0 ? (
            <p className="text-gray-500 text-sm">該当する会員はいません。</p>
          ) : (
            <div className="bg-white border rounded-xl overflow-x-auto">
              <table className="w-full min-w-[720px] table-fixed text-sm">
                <colgroup>
                  <col className="w-24" /><col /><col className="w-48" /><col className="w-40" /><col className="w-20" />
                </colgroup>
                <thead className="bg-gray-50 border-b text-gray-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">くじ番号</th>
                    <th className="px-3 py-2 text-left font-medium">氏名</th>
                    <th className="px-3 py-2 text-left font-medium">部署</th>
                    <th className="px-3 py-2 text-left font-medium">エントリー日時</th>
                    <th className="px-3 py-2 text-right font-medium">票数</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(m => (
                    <tr key={m.id} className="border-b last:border-0 hover:bg-gray-50">
                      <td className="px-3 py-2 font-mono font-bold">{m.lottery_no ?? <span className="text-gray-300 font-normal">-</span>}</td>
                      <td className="px-3 py-2">
                        <p className="truncate text-gray-800" title={m.name}>
                          {m.name}
                          {!m.is_member && <span className="ml-2 text-xs bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded">会員フラグなし</span>}
                        </p>
                        {m.furigana && <p className="text-xs text-gray-400 truncate">{m.furigana}</p>}
                      </td>
                      <td className="px-3 py-2 truncate text-gray-600">{m.department ?? "-"}</td>
                      <td className="px-3 py-2 text-gray-600">{m.entry_at ? formatJst(m.entry_at) : <span className="text-gray-300">未エントリー</span>}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{m.vote_count}{data.event ? ` / ${data.event.votes_per_user}` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
