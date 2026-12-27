"use client"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { ExternalLink, Gift, Minus, Plus, Ticket } from "lucide-react"
import { Button } from "@/components/ui/button"
import { formatJst, periodOf, type MidoriPeriod } from "@/lib/midori-shared"

type EventInfo = {
  id: string; year: number; title: string
  vote_start_at: string; vote_end_at: string; votes_per_user: number
}
type Me = {
  id: string; name: string | null; is_member: boolean; is_organizer: boolean
  server_time: string; event: EventInfo | null; period: MidoriPeriod | null
  entry: { lottery_no: number; created_at: string } | null
}
type Prize = {
  id: string; prize_no: number; name: string; model_no: string | null; description: string | null
  url: string | null; image_url: string | null; vote_count: number
}
type Board = {
  server_time: string; event: EventInfo; period: MidoriPeriod; lottery_no: number
  prizes: Prize[]; my_votes: string[]
  stats: { member_count: number; entry_count: number; voted_member_count: number; total_votes: number }
}

const pad2 = (n: number) => String(n).padStart(2, "0")
function remainText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${d > 0 ? `${d}日 ` : ""}${pad2(h)}:${pad2(m)}:${pad2(s % 60)}`
}
const countOf = (ids: string[]) => ids.reduce<Record<string, number>>((acc, id) => { acc[id] = (acc[id] ?? 0) + 1; return acc }, {})
const sameCounts = (a: Record<string, number>, b: Record<string, number>) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const k of keys) if ((a[k] ?? 0) !== (b[k] ?? 0)) return false
  return true
}

export default function MidoriVotePage() {
  const [me, setMe] = useState<Me | null>(null)
  const [board, setBoard] = useState<Board | null>(null)
  const [fetching, setFetching] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [offset, setOffset] = useState(0) // サーバーの時刻 − この端末の時刻
  const [now, setNow] = useState(() => Date.now())
  const [draft, setDraft] = useState<Record<string, number>>({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const loadBoard = useCallback(async (): Promise<boolean> => {
    const res = await fetch("/api/midori/board")
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setLoadError(data.error ?? "読み込みに失敗しました"); return false }
    const b = data as Board
    setBoard(b)
    setOffset(new Date(b.server_time).getTime() - Date.now())
    setDraft(countOf(b.my_votes))
    return true
  }, [])

  const load = useCallback(async () => {
    const res = await fetch("/api/midori/me")
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setLoadError(data.error ?? "読み込みに失敗しました"); setFetching(false); return }
    setLoadError("")
    const m = data as Me
    setMe(m)
    setOffset(new Date(m.server_time).getTime() - Date.now())
    if (m.is_member && m.entry) await loadBoard()
    else setBoard(null)
    setFetching(false)
  }, [loadBoard])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  const event = board?.event ?? me?.event ?? null
  const serverNow = now + offset
  const livePeriod: MidoriPeriod | null = event ? periodOf(event.vote_start_at, event.vote_end_at, new Date(serverNow)) : null

  // 開始・締切の時刻をまたいだら、1回だけ読み込み直す
  const reloadedFor = useRef<MidoriPeriod | null>(null)
  useEffect(() => {
    const shown = board?.period ?? me?.period ?? null
    if (!livePeriod || !shown || livePeriod === shown) return
    if (reloadedFor.current === livePeriod) return
    reloadedFor.current = livePeriod
    load()
  }, [livePeriod, board?.period, me?.period, load])

  const savedCounts = useMemo(() => countOf(board?.my_votes ?? []), [board])
  const used = Object.values(draft).reduce((s, n) => s + n, 0)
  const limit = event?.votes_per_user ?? 0
  const remaining = limit - used
  const changed = !sameCounts(draft, savedCounts)
  const canVote = board?.period === "open" && livePeriod === "open"

  const change = (prizeId: string, delta: number) => {
    setMessage(""); setError("")
    setDraft(prev => {
      const next = Math.max(0, (prev[prizeId] ?? 0) + delta)
      const total = Object.values(prev).reduce((s, n) => s + n, 0) - (prev[prizeId] ?? 0) + next
      if (total > limit) return prev
      return { ...prev, [prizeId]: next }
    })
  }

  const putVotes = async (prizeIds: string[], doneMessage: string) => {
    setSaving(true); setMessage(""); setError("")
    const res = await fetch("/api/midori/votes", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prize_ids: prizeIds }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(data.error ?? "保存に失敗しました")
      if (res.status === 409) await loadBoard()
      setSaving(false)
      return
    }
    await loadBoard()
    setMessage(doneMessage)
    setSaving(false)
  }

  const submitVotes = () => {
    if (!board) return
    // 景品の番号の順に、配った票を1票ずつ並べる
    const ids = board.prizes.flatMap(p => Array.from({ length: draft[p.id] ?? 0 }, () => p.id))
    putVotes(ids, ids.length === 0 ? "投票を取り消しました" : `${ids.length}票を投票しました`)
  }
  const cancelAll = () => {
    if (!confirm("投票をすべて取り消します。よろしいですか？（期間中なら、また投票できます）")) return
    putVotes([], "投票をすべて取り消しました")
  }

  const doEntry = async () => {
    setSaving(true); setError("")
    const res = await fetch("/api/midori/entry", { method: "POST" })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setError(data.error ?? "エントリーに失敗しました"); setSaving(false); return }
    await load()
    setMessage(`エントリーしました。くじ番号は ${data.lottery_no} 番です`)
    setSaving(false)
  }

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 mb-4 md:mb-6">
      <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2">
        <Gift className="w-6 h-6 text-green-600" />
        {event ? event.title : "みどり会 景品投票"}
      </h1>
      {me?.is_organizer && (
        <div className="hidden md:flex gap-2">
          <Link href="/dashboard/midori/prizes"><Button variant="outline" size="sm">景品管理</Button></Link>
          <Link href="/dashboard/midori/members"><Button variant="outline" size="sm">会員一覧</Button></Link>
        </div>
      )}
    </div>
  )

  if (fetching) return <div>{header}<p className="animate-pulse text-gray-500">読み込み中...</p></div>
  if (!me) return <div>{header}<p className="text-red-600">{loadError || "読み込みに失敗しました"}</p></div>

  if (!event) {
    return (
      <div>
        {header}
        <p className="text-gray-600">今年の投票は、まだ設定されていません。</p>
        {me.is_organizer && <p className="text-sm text-gray-500 mt-2">「景品管理」から、年度の設定（投票期間）を登録してください。</p>}
      </div>
    )
  }

  const periodBox = (
    <div className="bg-white border rounded-xl p-4 mb-4 flex flex-wrap items-center gap-x-6 gap-y-2">
      <div className="text-sm text-gray-600">
        投票期間：{formatJst(event.vote_start_at)} 〜 {formatJst(event.vote_end_at)}
        <span className="ml-2 text-gray-400">（1人{event.votes_per_user}票まで）</span>
      </div>
      {livePeriod === "before" && (
        <div className="text-sm">開始まで <span className="font-mono font-bold text-lg text-green-700">{remainText(new Date(event.vote_start_at).getTime() - serverNow)}</span></div>
      )}
      {livePeriod === "open" && (
        <div className="text-sm">締切まで <span className="font-mono font-bold text-lg text-red-600">{remainText(new Date(event.vote_end_at).getTime() - serverNow)}</span></div>
      )}
      {livePeriod === "closed" && <div className="text-sm font-semibold text-gray-700">投票は締め切りました</div>}
    </div>
  )
  const notices = (
    <>
      {message && <p className="mb-3 text-sm text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2">{message}</p>}
      {error && <p className="mb-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>}
    </>
  )

  // 会員でない幹事：投票はできない
  if (!me.is_member) {
    return (
      <div>
        {header}
        {periodBox}
        <p className="text-gray-600">幹事として表示しています。エントリーと投票は、みどり会会員だけができます。</p>
        <p className="text-sm text-gray-500 mt-2">景品の登録は「景品管理」、くじ番号と投票の状況は「会員一覧」で確認できます。</p>
      </div>
    )
  }

  // エントリー前：景品は出さない
  if (!me.entry) {
    return (
      <div>
        {header}
        {periodBox}
        {notices}
        {livePeriod === "before" && (
          <p className="text-gray-600">投票は {formatJst(event.vote_start_at)} から始まります。始まったら、エントリーしてください。</p>
        )}
        {livePeriod === "open" && (
          <div className="bg-white border rounded-xl p-6 md:p-8 text-center max-w-xl">
            <Ticket className="w-10 h-10 mx-auto text-green-600 mb-3" />
            <p className="text-gray-700 mb-1">まず、エントリーしてください。</p>
            <p className="text-sm text-gray-500 mb-5">エントリーすると、くじ番号が発行され、景品の一覧を見て投票できるようになります。エントリーは取り消せません。</p>
            <Button size="lg" onClick={doEntry} disabled={saving} className="w-full md:w-auto px-10">
              {saving ? "処理中..." : "エントリー"}
            </Button>
          </div>
        )}
        {livePeriod === "closed" && <p className="text-gray-600">投票は締め切りました。エントリーはありませんでした。</p>}
      </div>
    )
  }

  if (!board) {
    // エントリー直後などで、景品をまだ取りに行っている間は「読み込み中」を出す（エラーがあるときだけ、エラーを出す）
    return (
      <div>
        {header}
        {periodBox}
        {loadError
          ? <p className="text-red-600">{loadError}</p>
          : <p className="animate-pulse text-gray-500">読み込み中...</p>}
      </div>
    )
  }

  const rate = board.stats.member_count > 0 ? Math.round((board.stats.voted_member_count / board.stats.member_count) * 1000) / 10 : 0
  const maxCount = Math.max(1, ...board.prizes.map(p => p.vote_count))

  return (
    <div className={canVote ? "pb-24" : ""}>
      {header}
      <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-4 flex items-center gap-3">
        <Ticket className="w-6 h-6 text-green-700 shrink-0" />
        <div>
          <p className="text-xs text-green-800">あなたのくじ番号</p>
          <p className="text-2xl font-bold text-green-800 font-mono">{board.lottery_no}</p>
        </div>
      </div>
      {periodBox}
      {notices}

      {board.prizes.length === 0 ? (
        <p className="text-gray-500">景品は、まだ登録されていません。</p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 mb-8">
          {board.prizes.map(p => {
            const mine = draft[p.id] ?? 0
            return (
              <div key={p.id} className={`bg-white border rounded-xl overflow-hidden flex flex-col ${mine > 0 ? "border-green-500 ring-2 ring-green-200" : ""}`}>
                <div className="relative overflow-hidden aspect-square bg-gray-50 flex items-center justify-center">
                  {p.image_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={p.image_url} alt={p.name} className="absolute inset-0 w-full h-full object-contain p-2" />
                    : <Gift className="w-12 h-12 text-gray-300" />}
                </div>
                <div className="p-3 flex-1 flex flex-col gap-1">
                  <p className="text-xs text-gray-500">No. {p.prize_no}</p>
                  <p className="text-sm font-semibold text-gray-800 line-clamp-2">{p.name}</p>
                  {p.model_no && <p className="text-xs text-gray-500">型番：{p.model_no}</p>}
                  {p.description && <p className="text-xs text-gray-600 whitespace-pre-wrap mt-1 line-clamp-3">{p.description}</p>}
                  {p.url && (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1 mt-1">
                      詳しく見る<ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <div className="mt-auto pt-3 flex flex-col gap-2">
                    <span className="text-sm text-gray-600">現在 <span className="font-bold text-gray-800">{p.vote_count}</span> 票</span>
                    {canVote ? (
                      <div className="flex items-center justify-center gap-2">
                        <Button variant="outline" size="icon-sm" onClick={() => change(p.id, -1)} disabled={saving || mine === 0} aria-label="1票減らす"><Minus className="w-4 h-4" /></Button>
                        <span className="w-6 text-center font-bold text-green-700">{mine}</span>
                        <Button variant="outline" size="icon-sm" onClick={() => change(p.id, 1)} disabled={saving || remaining <= 0} aria-label="1票増やす"><Plus className="w-4 h-4" /></Button>
                      </div>
                    ) : (
                      mine > 0 && <span className="text-sm font-semibold text-green-700">あなたの票：{mine}</span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <section className="bg-white border rounded-xl p-4 md:p-6">
        <h2 className="font-semibold mb-3">{livePeriod === "closed" ? "投票の結果" : "途中経過"}</h2>
        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600 mb-4">
          <span>投票率 <span className="font-bold text-gray-800">{rate}%</span>（{board.stats.voted_member_count} / {board.stats.member_count}人）</span>
          <span>エントリー {board.stats.entry_count}人</span>
          <span>総票数 {board.stats.total_votes}票</span>
        </div>
        <div className="space-y-2">
          {board.prizes.map(p => (
            <div key={p.id} className="flex items-center gap-2 text-sm">
              <span className="w-32 md:w-56 truncate text-gray-700" title={p.name}>{p.prize_no}. {p.name}</span>
              <div className="flex-1 bg-gray-100 rounded h-5 overflow-hidden">
                <div className="bg-green-500 h-full rounded" style={{ width: `${(p.vote_count / maxCount) * 100}%` }} />
              </div>
              <span className="w-10 text-right tabular-nums">{p.vote_count}</span>
            </div>
          ))}
        </div>
      </section>

      {canVote && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t shadow-lg px-4 py-3">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center gap-3 justify-end">
            <span className="text-sm mr-auto">
              残り <span className="font-bold text-lg text-green-700">{remaining}</span> 票
              {changed && <span className="ml-2 text-xs text-amber-600">（まだ保存していません）</span>}
            </span>
            {board.my_votes.length > 0 && (
              <Button variant="outline" onClick={cancelAll} disabled={saving}>すべて取り消す</Button>
            )}
            <Button onClick={submitVotes} disabled={saving || !changed}>{saving ? "保存中..." : "投票する"}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
