"use client"
import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Gift } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatJst } from "@/lib/midori-shared"

type EventData = {
  id: string; year: number; title: string
  vote_start_at: string; vote_end_at: string; vote_start_input: string; vote_end_input: string
  votes_per_user: number; next_lottery_no: number
}
type Prize = {
  id: string; prize_no: number; name: string; model_no: string | null; description: string | null
  url: string | null; price: number | null; image_key: string | null; image_url: string | null; vote_count: number
}
type PrizeForm = {
  prize_no: string; name: string; model_no: string; description: string; url: string; price: string
  image_key: string | null; image_preview: string | null
}

const emptyPrizeForm = (no: number): PrizeForm => ({
  prize_no: String(no), name: "", model_no: "", description: "", url: "", price: "", image_key: null, image_preview: null,
})
const jstYear = () => new Date(Date.now() + 9 * 60 * 60 * 1000).getUTCFullYear()
const yen = (n: number | null) => (n === null ? "-" : `${n.toLocaleString("ja-JP")}円`)

// 画像をブラウザで縮小して JPEG にする（長い辺を maxSize まで。透過は白で塗る）
async function resizeImage(file: File, maxSize = 1200): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("画像を変換できません")
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, w, h)
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("画像を変換できません"))), "image/jpeg", 0.85),
  )
}

export default function MidoriPrizesPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null)
  const [event, setEvent] = useState<EventData | null>(null)
  const [prizes, setPrizes] = useState<Prize[]>([])
  const [fetching, setFetching] = useState(true)

  // 年度の設定
  const [evYear, setEvYear] = useState(String(jstYear()))
  const [evTitle, setEvTitle] = useState("")
  const [evStart, setEvStart] = useState("")
  const [evEnd, setEvEnd] = useState("")
  const [evVotes, setEvVotes] = useState("3")
  const [evSaving, setEvSaving] = useState(false)
  const [evMessage, setEvMessage] = useState("")
  const [evError, setEvError] = useState("")

  // 景品のフォーム（editId: null＝新規、undefined＝閉じている）
  const [editId, setEditId] = useState<string | null | undefined>(undefined)
  const [form, setForm] = useState<PrizeForm>(emptyPrizeForm(1))
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const fileRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)

  const applyEvent = (e: EventData | null) => {
    setEvent(e)
    if (e) {
      setEvYear(String(e.year)); setEvTitle(e.title)
      setEvStart(e.vote_start_input); setEvEnd(e.vote_end_input); setEvVotes(String(e.votes_per_user))
    } else {
      const y = jstYear()
      setEvYear(String(y)); setEvTitle(`${y}年 みどり会 納会 景品投票`)
    }
  }

  const loadPrizes = useCallback(async () => {
    const res = await fetch("/api/midori/prizes")
    if (!res.ok) return
    const data = await res.json()
    setPrizes(data.prizes ?? [])
  }, [])

  const load = useCallback(async () => {
    const res = await fetch("/api/midori/events")
    if (res.status === 401 || res.status === 403) { setAllowed(false); setFetching(false); return }
    setAllowed(true)
    const data = await res.json().catch(() => ({}))
    applyEvent(data.event ?? null)
    await loadPrizes()
    setFetching(false)
  }, [loadPrizes])

  useEffect(() => { load() }, [load])

  const saveEvent = async () => {
    setEvSaving(true); setEvMessage(""); setEvError("")
    const res = await fetch("/api/midori/events", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ year: Number(evYear), title: evTitle, vote_start_at: evStart, vote_end_at: evEnd, votes_per_user: Number(evVotes) }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setEvError(data.error ?? "保存に失敗しました"); setEvSaving(false); return }
    applyEvent(data.event)
    await loadPrizes()
    setEvMessage("年度の設定を保存しました")
    setEvSaving(false)
  }

  const nextPrizeNo = prizes.reduce((m, p) => Math.max(m, p.prize_no), 0) + 1
  const openNew = () => {
    setEditId(null); setForm(emptyPrizeForm(nextPrizeNo)); setError(""); setMessage("")
    window.scrollTo({ top: 0 })
  }
  const openEdit = (p: Prize) => {
    setEditId(p.id)
    setForm({
      prize_no: String(p.prize_no), name: p.name, model_no: p.model_no ?? "", description: p.description ?? "",
      url: p.url ?? "", price: p.price === null ? "" : String(p.price), image_key: p.image_key, image_preview: p.image_url,
    })
    setError(""); setMessage("")
    window.scrollTo({ top: 0 })
  }
  const closeForm = () => { setEditId(undefined); setError("") }

  const onPickImage = async (file: File | undefined) => {
    if (!file) return
    setUploading(true); setError("")
    try {
      const blob = await resizeImage(file)
      const base = file.name.replace(/\.[^.]*$/, "") || "image"
      const pre = await fetch("/api/midori/prizes/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: `${base}.jpg` }),
      })
      const preData = await pre.json().catch(() => ({}))
      if (!pre.ok) { setError(preData.error ?? "画像の登録に失敗しました"); return }
      const put = await fetch(preData.url, { method: "PUT", body: blob })
      if (!put.ok) { setError("画像のアップロードに失敗しました"); return }
      setForm(f => ({ ...f, image_key: preData.key, image_preview: URL.createObjectURL(blob) }))
    } catch {
      setError("画像を読み込めませんでした。PNG・JPEG・WebP の画像を選んでください")
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ""
    }
  }

  const savePrize = async () => {
    setSaving(true); setError(""); setMessage("")
    const body = {
      prize_no: form.prize_no, name: form.name, model_no: form.model_no, description: form.description,
      url: form.url, price: form.price, image_key: form.image_key,
    }
    const res = editId
      ? await fetch(`/api/midori/prizes/${editId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      : await fetch("/api/midori/prizes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setError(data.error ?? "保存に失敗しました"); setSaving(false); return }
    await loadPrizes()
    setMessage(editId ? "景品を更新しました" : "景品を登録しました")
    setEditId(undefined)
    setSaving(false)
  }

  const deletePrize = async (p: Prize) => {
    if (!confirm(`景品「${p.prize_no}. ${p.name}」を削除します。よろしいですか？`)) return
    setMessage(""); setError("")
    const res = await fetch(`/api/midori/prizes/${p.id}`, { method: "DELETE" })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { setError(data.error ?? "削除に失敗しました"); return }
    await loadPrizes()
    setMessage("景品を削除しました")
  }

  // Excelの出力・取り込み（ユーザーマスタと同じ流儀）
  const handleExport = () => { window.location.href = "/api/midori/prizes/export" }
  const postImport = async (file: File, dryRun: boolean) => {
    const fd = new FormData()
    fd.append("file", file)
    fd.append("dry_run", dryRun ? "1" : "0")
    const res = await fetch("/api/midori/prizes/import", { method: "POST", body: fd })
    const data = await res.json().catch(() => ({}))
    return { ok: res.ok, data }
  }
  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setMessage(""); setError(""); setImporting(true)
    try {
      // 1回目：書き込まずに、件数とエラーを確かめる
      const check = await postImport(file, true)
      if (!check.ok) { setError(check.data.error ?? "取り込みの確認に失敗しました"); return }
      const errs: string[] = check.data.errors ?? []
      const errText = errs.length > 0 ? `\n\n次の${errs.length}行は取り込みません：\n${errs.join("\n")}` : ""
      if (check.data.created === 0 && check.data.updated === 0) {
        setError(`取り込む行がありません（変更なし${check.data.unchanged}件）${errText}`)
        return
      }
      const ok = confirm(
        `${check.data.year}年度の景品に取り込みます。\n` +
        `追加${check.data.created}件、更新${check.data.updated}件（変更なし${check.data.unchanged}件）\n` +
        `画像は変わりません。Excelにない景品は、消しません。${errText}\n\nよろしいですか？`,
      )
      if (!ok) return
      // 2回目：書き込む
      const run = await postImport(file, false)
      if (!run.ok) { setError(run.data.error ?? "取り込みに失敗しました"); return }
      await loadPrizes()
      setMessage(`取り込みました：追加${run.data.created}件、更新${run.data.updated}件（変更なし${run.data.unchanged}件）`)
      if ((run.data.errors ?? []).length > 0) setError(`取り込まなかった行：\n${run.data.errors.join("\n")}`)
    } finally {
      setImporting(false)
    }
  }

  const inputCls = "w-full"
  const header = (
    <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
      <h1 className="text-2xl font-bold flex items-center gap-2"><Gift className="w-6 h-6 text-green-600" />みどり会 景品管理</h1>
      <div className="flex gap-2">
        <Link href="/dashboard/midori"><Button variant="outline" size="sm">投票画面</Button></Link>
        <Link href="/dashboard/midori/members"><Button variant="outline" size="sm">会員一覧</Button></Link>
        <Link href="/dashboard/midori/print"><Button variant="outline" size="sm">くじ印刷</Button></Link>
        <Link href="/dashboard/midori/report"><Button variant="outline" size="sm">集計</Button></Link>
      </div>
    </div>
  )

  if (fetching) return <div>{header}<p className="animate-pulse text-gray-500">読み込み中...</p></div>
  if (!allowed) return <div>{header}<p className="text-red-600">みどり会幹事のみ利用できます。</p></div>

  return (
    <div>
      {header}

      {/* 年度の設定 */}
      <section className="bg-white border rounded-xl p-4 md:p-6 mb-6">
        <h2 className="font-semibold mb-1">年度の設定</h2>
        <p className="text-xs text-gray-500 mb-4">
          年度で登録・更新します（違う年度を入れて保存すると、新しい年度になり、投票画面はその年度に切り替わります）。日時は日本時間です。エントリーと投票は、この期間の中だけできます。
          {event && <>　次に発行するくじ番号：{event.next_lottery_no}</>}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
          <div className="md:col-span-1 space-y-1">
            <Label>年度</Label>
            <Input className={inputCls} type="number" autoComplete="off" value={evYear} onChange={e => setEvYear(e.target.value)} />
          </div>
          <div className="md:col-span-5 space-y-1">
            <Label>名称</Label>
            <Input className={inputCls} autoComplete="off" value={evTitle} onChange={e => setEvTitle(e.target.value)} />
          </div>
          <div className="md:col-span-2 space-y-1">
            <Label>投票開始</Label>
            <Input className={inputCls} type="datetime-local" autoComplete="off" value={evStart} onChange={e => setEvStart(e.target.value)} />
          </div>
          <div className="md:col-span-2 space-y-1">
            <Label>投票締切</Label>
            <Input className={inputCls} type="datetime-local" autoComplete="off" value={evEnd} onChange={e => setEvEnd(e.target.value)} />
          </div>
          <div className="md:col-span-1 space-y-1">
            <Label>1人の票数</Label>
            <Input className={inputCls} type="number" min={1} max={10} autoComplete="off" value={evVotes} onChange={e => setEvVotes(e.target.value)} />
          </div>
          <div className="md:col-span-1">
            <Button className="w-full" onClick={saveEvent} disabled={evSaving}>{evSaving ? "保存中..." : event && Number(evYear) === event.year ? "更新する" : "登録する"}</Button>
          </div>
        </div>
        {event && <p className="text-xs text-gray-500 mt-3">現在の期間：{formatJst(event.vote_start_at)} 〜 {formatJst(event.vote_end_at)}</p>}
        {evMessage && <p className="text-sm text-green-700 mt-2">{evMessage}</p>}
        {evError && <p className="text-sm text-red-600 mt-2">{evError}</p>}
      </section>

      {/* 景品のフォーム */}
      {editId !== undefined && (
        <section className="bg-white border rounded-xl p-4 md:p-6 mb-6">
          <h2 className="font-semibold mb-4">{editId ? "景品の編集" : "景品の登録"}</h2>
          <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
            <div className="md:col-span-1 space-y-1">
              <Label>番号</Label>
              <Input className={inputCls} type="number" min={1} autoComplete="off" value={form.prize_no} onChange={e => setForm(f => ({ ...f, prize_no: e.target.value }))} />
            </div>
            <div className="md:col-span-3 space-y-1">
              <Label>景品名</Label>
              <Input className={inputCls} autoComplete="off" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div className="md:col-span-2 space-y-1">
              <Label>型番</Label>
              <Input className={inputCls} autoComplete="off" value={form.model_no} onChange={e => setForm(f => ({ ...f, model_no: e.target.value }))} />
            </div>
            <div className="md:col-span-6 space-y-1">
              <Label>説明</Label>
              <Textarea rows={3} autoComplete="off" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
            <div className="md:col-span-4 space-y-1">
              <Label>リンク（http:// または https://）</Label>
              <Input className={inputCls} autoComplete="off" value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))} />
            </div>
            <div className="md:col-span-2 space-y-1">
              <Label>価格（円・幹事だけに表示）</Label>
              <Input className={inputCls} inputMode="numeric" autoComplete="off" value={form.price} onChange={e => setForm(f => ({ ...f, price: e.target.value }))} />
            </div>
            <div className="md:col-span-6 space-y-2">
              <Label>画像</Label>
              <div className="flex flex-wrap items-center gap-4">
                <div className="w-40 aspect-[4/3] bg-gray-50 border rounded flex items-center justify-center overflow-hidden">
                  {form.image_preview
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={form.image_preview} alt="" className="w-full h-full object-contain" />
                    : <Gift className="w-8 h-8 text-gray-300" />}
                </div>
                <div className="space-y-2">
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" autoComplete="off" className="text-sm"
                    onChange={e => onPickImage(e.target.files?.[0])} disabled={uploading} />
                  {uploading && <p className="text-xs text-gray-500 animate-pulse">アップロード中...</p>}
                  {form.image_key && (
                    <button type="button" className="text-xs text-red-600 hover:underline block"
                      onClick={() => setForm(f => ({ ...f, image_key: null, image_preview: null }))}>画像を外す</button>
                  )}
                  <p className="text-xs text-gray-400">長い辺を1200pxまでに縮めて、JPEGで保存します。保存するまで、景品には反映されません。</p>
                </div>
              </div>
            </div>
          </div>
          {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
          <div className="flex gap-2 mt-4">
            <Button onClick={savePrize} disabled={saving || uploading}>{saving ? "保存中..." : editId ? "更新する" : "登録する"}</Button>
            <Button variant="outline" onClick={closeForm} disabled={saving}>キャンセル</Button>
          </div>
        </section>
      )}

      {/* 景品の一覧 */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-semibold">景品の一覧（{prizes.length}件）</h2>
          {event && editId === undefined && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={handleExport}>Excel出力</Button>
              <Button variant="outline" size="sm" onClick={() => importRef.current?.click()} disabled={importing}>
                {importing ? "取り込み中..." : "Excel取り込み"}
              </Button>
              <input ref={importRef} type="file" accept=".xlsx" autoComplete="off" className="hidden" onChange={handleImport} />
              <Button size="sm" onClick={openNew}>景品を登録</Button>
            </div>
          )}
        </div>
        {message && <p className="text-sm text-green-700 mb-2">{message}</p>}
        {editId === undefined && error && <p className="text-sm text-red-600 mb-2 whitespace-pre-line">{error}</p>}
        {!event ? (
          <p className="text-gray-500 text-sm">先に、年度の設定を登録してください。</p>
        ) : prizes.length === 0 ? (
          <p className="text-gray-500 text-sm">景品は、まだ登録されていません。</p>
        ) : (
          <div className="bg-white border rounded-xl overflow-x-auto">
            <table className="w-full min-w-[760px] table-fixed text-sm">
              <colgroup>
                <col className="w-16" /><col className="w-24" /><col /><col className="w-28" /><col className="w-20" /><col className="w-36" />
              </colgroup>
              <thead className="bg-gray-50 border-b text-gray-600">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">番号</th>
                  <th className="px-3 py-2 text-left font-medium">画像</th>
                  <th className="px-3 py-2 text-left font-medium">景品名・型番</th>
                  <th className="px-3 py-2 text-right font-medium">価格</th>
                  <th className="px-3 py-2 text-right font-medium">票数</th>
                  <th className="px-3 py-2 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody>
                {prizes.map(p => (
                  <tr key={p.id} className="border-b last:border-0 hover:bg-gray-50">
                    <td className="px-3 py-2 font-mono">{p.prize_no}</td>
                    <td className="px-3 py-2">
                      <div className="w-16 aspect-[4/3] bg-gray-50 rounded flex items-center justify-center overflow-hidden">
                        {p.image_url
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={p.image_url} alt="" className="w-full h-full object-contain" />
                          : <Gift className="w-5 h-5 text-gray-300" />}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <p className="font-medium text-gray-800 truncate" title={p.name}>{p.name}</p>
                      {p.model_no && <p className="text-xs text-gray-500 truncate">型番：{p.model_no}</p>}
                      {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline truncate block">{p.url}</a>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{yen(p.price)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.vote_count}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="flex gap-2 justify-end">
                        <Button variant="outline" size="sm" onClick={() => openEdit(p)}>編集</Button>
                        <Button variant="destructive" size="sm" onClick={() => deletePrize(p)} disabled={p.vote_count > 0}
                          title={p.vote_count > 0 ? "票が入っている景品は削除できません" : undefined}>削除</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
