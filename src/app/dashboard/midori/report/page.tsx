"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Gift } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EMAIL_NAME_NOTE, votesLabel, type MidoriReport, type ReportName } from "@/lib/midori-report"

const yen = (n: number | null) => (n === null ? "-" : `${n.toLocaleString("ja-JP")}円`)
const dash = <span className="text-gray-300">-</span>

function NameCell({ n, children }: { n: ReportName; children?: React.ReactNode }) {
  return (
    <p className="truncate text-gray-800" title={n.name}>
      {n.name}
      {n.name_is_email && <span className="ml-2 text-xs bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded">{EMAIL_NAME_NOTE}</span>}
      {children}
    </p>
  )
}

function Section({ title, children }: { title: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="font-semibold mb-3">{title}</h2>
      {children}
    </section>
  )
}

const tableWrap = "bg-white border rounded-xl overflow-x-auto"
const th = "px-3 py-2 text-left font-medium"
const td = "px-3 py-2"

export default function MidoriReportPage() {
  const [data, setData] = useState<MidoriReport | null>(null)
  const [fetching, setFetching] = useState(true)
  const [error, setError] = useState("")
  const [sample, setSample] = useState(false)

  useEffect(() => {
    (async () => {
      const isSample = new URLSearchParams(window.location.search).get("sample") === "1"
      setSample(isSample)
      const res = await fetch(`/api/midori/admin/report${isSample ? "?sample=1" : ""}`)
      const d = await res.json().catch(() => ({}))
      if (!res.ok) setError(d.error ?? "読み込みに失敗しました")
      else setData(d as MidoriReport)
      setFetching(false)
    })()
  }, [])

  const handleExport = () => { window.location.href = `/api/midori/admin/report/export${sample ? "?sample=1" : ""}` }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Gift className="w-6 h-6 text-green-600" />みどり会 集計</h1>
      <div className="flex flex-wrap gap-2">
        <Link href="/dashboard/midori/prizes"><Button variant="outline" size="sm">景品管理</Button></Link>
        <Link href="/dashboard/midori/members"><Button variant="outline" size="sm">会員一覧</Button></Link>
        <Link href="/dashboard/midori/print"><Button variant="outline" size="sm">くじ印刷</Button></Link>
        {data?.event && <Button size="sm" onClick={handleExport}>Excel出力</Button>}
      </div>
    </div>
  )

  return (
    <div>
      {header}
      {fetching ? (
        <p className="animate-pulse text-gray-500">読み込み中...</p>
      ) : error ? (
        <p className="text-red-600">{error}</p>
      ) : !data ? null : (
        <>
          {data.sample && (
            <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-800">
              サンプル表示中（ダミーのデータです。実際の投票とは関係ありません）
            </div>
          )}
          {!data.event ? (
            <p className="text-gray-500 text-sm">今年の投票は、まだ設定されていません。</p>
          ) : (
            <>
              <p className="text-sm text-gray-600 mb-2">{data.event.title}</p>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600 mb-6">
                <span>景品 <span className="font-bold text-gray-800">{data.prizes.length}</span>件</span>
                <span>エントリー済み <span className="font-bold text-gray-800">{data.entry_count}</span>人</span>
                <span>未エントリーの会員 <span className="font-bold text-gray-800">{data.not_entered.length}</span>人</span>
                <span>総票数 <span className="font-bold text-gray-800">{data.prizes.reduce((s, p) => s + p.vote_total, 0)}</span>票</span>
              </div>

              {/* 1. 景品詳細 */}
              <Section title={<>景品詳細（{data.prizes.length}件）<span className="ml-2 text-xs font-normal text-gray-500">価格は幹事だけに表示</span></>}>
                {data.prizes.length === 0 ? (
                  <p className="text-gray-500 text-sm">景品が登録されていません。</p>
                ) : (
                  <div className={tableWrap}>
                    <table className="w-full min-w-[960px] table-fixed text-sm">
                      <colgroup>
                        <col className="w-16" /><col className="w-56" /><col className="w-32" /><col /><col className="w-48" /><col className="w-28" /><col className="w-20" />
                      </colgroup>
                      <thead className="bg-gray-50 border-b text-gray-600">
                        <tr>
                          <th className={th}>番号</th>
                          <th className={th}>名前</th>
                          <th className={th}>型番</th>
                          <th className={th}>内容</th>
                          <th className={th}>リンク</th>
                          <th className={`${th} text-right`}>価格</th>
                          <th className={`${th} text-right`}>票の合計</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.prizes.map(p => (
                          <tr key={p.prize_no} className="border-b last:border-0 hover:bg-gray-50 align-top">
                            <td className={`${td} font-mono`}>{p.prize_no}</td>
                            <td className={`${td} font-medium text-gray-800 break-words`}>{p.name}</td>
                            <td className={`${td} text-gray-600 break-words`}>{p.model_no ?? dash}</td>
                            <td className={`${td} text-gray-600 whitespace-pre-line break-words`}>{p.description ?? dash}</td>
                            <td className={td}>
                              {p.url
                                ? <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline truncate block" title={p.url}>{p.url}</a>
                                : dash}
                            </td>
                            <td className={`${td} text-right tabular-nums`}>{yen(p.price)}</td>
                            <td className={`${td} text-right tabular-nums font-bold`}>{p.vote_total}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>

              {/* 2(a). 投票明細（会員ごと） */}
              <Section title={<>投票明細（会員ごと・{data.voters.length}人）</>}>
                {data.voters.length === 0 ? (
                  <p className="text-gray-500 text-sm">エントリーした人は、まだいません。</p>
                ) : (
                  <div className={tableWrap}>
                    <table className="w-full min-w-[720px] table-fixed text-sm">
                      <colgroup><col className="w-24" /><col className="w-64" /><col /><col className="w-20" /></colgroup>
                      <thead className="bg-gray-50 border-b text-gray-600">
                        <tr>
                          <th className={th}>くじ番号</th>
                          <th className={th}>名前</th>
                          <th className={th}>投票した景品</th>
                          <th className={`${th} text-right`}>票数</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.voters.map((v, i) => (
                          <tr key={i} className="border-b last:border-0 hover:bg-gray-50 align-top">
                            <td className={`${td} font-mono font-bold`}>{v.lottery_no ?? <span className="text-gray-300 font-normal">-</span>}</td>
                            <td className={td}>
                              <NameCell n={v}>
                                {!v.is_member && <span className="ml-2 text-xs bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded">会員フラグなし</span>}
                              </NameCell>
                            </td>
                            <td className={`${td} break-words`}>
                              {v.votes.length > 0 ? votesLabel(v.votes) : <span className="text-gray-400">未投票</span>}
                            </td>
                            <td className={`${td} text-right tabular-nums`}>{v.vote_total} / {data.event!.votes_per_user}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>

              {/* 2(b). 景品別 */}
              <Section title="景品別">
                {data.prizes.length === 0 ? (
                  <p className="text-gray-500 text-sm">景品が登録されていません。</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {data.prizes.map(p => (
                      <div key={p.prize_no} className="bg-white border rounded-xl overflow-hidden">
                        <div className="px-3 py-2 bg-gray-50 border-b flex items-baseline justify-between gap-2">
                          <p className="font-medium text-gray-800 truncate" title={p.name}><span className="font-mono mr-2">No.{p.prize_no}</span>{p.name}</p>
                          <p className="text-sm text-gray-600 shrink-0">{p.vote_total}票（{p.voters.length}人）</p>
                        </div>
                        {p.voters.length === 0 ? (
                          <p className="px-3 py-2 text-sm text-gray-400">投票なし</p>
                        ) : (
                          <table className="w-full table-fixed text-sm">
                            <colgroup><col className="w-24" /><col /><col className="w-16" /></colgroup>
                            <tbody>
                              {p.voters.map((v, i) => (
                                <tr key={i} className="border-b last:border-0">
                                  <td className={`${td} py-1.5 font-mono font-bold`}>{v.lottery_no ?? <span className="text-gray-300 font-normal">-</span>}</td>
                                  <td className={`${td} py-1.5`}><NameCell n={v} /></td>
                                  <td className={`${td} py-1.5 text-right tabular-nums`}>{v.votes}票</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Section>

              {/* 2(c). 未エントリー */}
              <Section title={<>未エントリーの会員（{data.not_entered.length}人）<span className="ml-2 text-xs font-normal text-gray-500">会員フラグがあり、エントリーしていない人</span></>}>
                {data.not_entered.length === 0 ? (
                  <p className="text-gray-500 text-sm">未エントリーの会員はいません。</p>
                ) : (
                  <div className={tableWrap}>
                    <table className="w-full min-w-[640px] table-fixed text-sm">
                      <colgroup><col /><col className="w-56" /><col className="w-48" /></colgroup>
                      <thead className="bg-gray-50 border-b text-gray-600">
                        <tr>
                          <th className={th}>名前</th>
                          <th className={th}>ふりがな</th>
                          <th className={th}>部署</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.not_entered.map((u, i) => (
                          <tr key={i} className="border-b last:border-0 hover:bg-gray-50">
                            <td className={td}><NameCell n={u} /></td>
                            <td className={`${td} truncate text-gray-600`}>{u.furigana || dash}</td>
                            <td className={`${td} truncate text-gray-600`}>{u.department ?? dash}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Section>
            </>
          )}
        </>
      )}
    </div>
  )
}
