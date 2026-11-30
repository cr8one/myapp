"use client"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { KANA_INDEX_GROUPS, toHiragana } from "@/components/ui/searchable-select-modal"
type Contact = {
  id: string; name: string; nameKana?: string | null; email?: string | null; phone?: string | null
  department?: string | null; position?: string | null; isPrimary: boolean; notes?: string | null
  company: { id: string; name: string }
}
const KANA_TABS = ["全", ...KANA_INDEX_GROUPS.map((g) => g.label), "他"]
// 検索用：ひらがな・カタカナの違いと大文字小文字を区別しない
const norm = (s: string) => toHiragana(s).toLowerCase()
export default function DevContactsPage() {
  const router = useRouter()
  const [contacts, setContacts] = useState<Contact[]>([])
  const [fetching, setFetching] = useState(true)
  const [query, setQuery] = useState("")
  const [kanaGroup, setKanaGroup] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/dev/contacts")
      .then((r) => r.json())
      .then((data) => setContacts(Array.isArray(data) ? data : []))
      .catch(() => setContacts([]))
      .finally(() => setFetching(false))
  }, [])
  // あかさたな絞り込み（「他」は、フリガナが空、または行に当てはまらない文字の担当者）
  const matchesKana = (c: Contact) => {
    if (!kanaGroup) return true
    const kana = toHiragana(c.nameKana ?? "")
    if (kanaGroup === "他") return !KANA_INDEX_GROUPS.some((g) => g.chars.some((ch) => kana.startsWith(ch)))
    const group = KANA_INDEX_GROUPS.find((g) => g.label === kanaGroup)
    return group ? group.chars.some((ch) => kana.startsWith(ch)) : true
  }
  const q = norm(query.trim())
  const filtered = contacts.filter(matchesKana).filter((c) =>
    q === "" ||
    [c.name, c.nameKana, c.company.name, c.department, c.position, c.email, c.phone, c.notes]
      .some((v) => norm(v ?? "").includes(q))
  )
  return (
    <div className="p-4 md:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">担当者管理</h1>
        <p className="text-xs text-gray-500 mt-1">担当者の追加・編集は、会社管理の詳細画面で行います</p>
      </div>
      <div className="mb-4">
        <Input
          placeholder="氏名・フリガナ・会社名・部署・役職・メール・電話・備考で検索..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="-mt-2 mb-4 flex flex-wrap gap-1">
        {KANA_TABS.map((tab) => {
          const active = tab === "全" ? kanaGroup === null : kanaGroup === tab
          return (
            <Button key={tab} variant={active ? "default" : "outline"} size="sm" className="px-3"
              onClick={() => setKanaGroup(tab === "全" ? null : tab)}>
              {tab}
            </Button>
          )
        })}
      </div>
      {!fetching && (
        <p className="mb-2 text-xs text-gray-500">
          {filtered.length === contacts.length ? `全${contacts.length}件` : `全${contacts.length}件中 ${filtered.length}件を表示`}
        </p>
      )}
      {fetching ? (
        <p className="text-center text-gray-400 py-8 animate-pulse">読み込み中...</p>
      ) : contacts.length === 0 ? (
        <p className="text-center text-gray-500 py-8">担当者が登録されていません</p>
      ) : filtered.length === 0 ? (
        <p className="text-center text-gray-500 py-8">該当する担当者がありません</p>
      ) : (
        <div className="bg-white border rounded-lg shadow-sm overflow-x-auto">
          <table className="w-full table-fixed text-sm min-w-[960px]">
            <colgroup>
              <col style={{ width: "18%" }} />
              <col style={{ width: "20%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "12%" }} />
              <col style={{ width: "18%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "6%" }} />
            </colgroup>
            <thead>
              <tr className="bg-gray-50 border-b text-xs text-gray-500">
                <th className="px-3 py-2 text-left font-medium">氏名</th>
                <th className="px-3 py-2 text-left font-medium">会社名</th>
                <th className="px-3 py-2 text-left font-medium">部署</th>
                <th className="px-3 py-2 text-left font-medium">役職</th>
                <th className="px-3 py-2 text-left font-medium">メール</th>
                <th className="px-3 py-2 text-left font-medium">TEL</th>
                <th className="px-3 py-2 text-left font-medium">主担当</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-gray-50 cursor-pointer"
                  onClick={() => router.push(`/dashboard/dev/companies/${c.company.id}`)}>
                  <td className="px-3 py-2">
                    <div className="font-bold text-gray-800">{c.name}</div>
                    {c.nameKana && <div className="text-xs text-gray-400">{c.nameKana}</div>}
                  </td>
                  <td className="px-3 py-2 text-gray-700">{c.company.name}</td>
                  <td className="px-3 py-2 text-gray-600">{c.department || <span className="text-gray-300">-</span>}</td>
                  <td className="px-3 py-2 text-gray-600">{c.position || <span className="text-gray-300">-</span>}</td>
                  <td className="px-3 py-2 text-gray-600 break-all">{c.email || <span className="text-gray-300">-</span>}</td>
                  <td className="px-3 py-2 text-gray-600">{c.phone || <span className="text-gray-300">-</span>}</td>
                  <td className="px-3 py-2">{c.isPrimary ? <Badge variant="secondary" className="text-xs">主担当</Badge> : <span className="text-gray-300">-</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
