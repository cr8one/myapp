// みどり会：幹事用の集計（景品詳細・投票明細・景品別・未エントリー）。
// サーバー（API・Excel出力）と画面（"use client"）の両方で使う。prisma を import しないこと
import type { XlsxSheetData } from "@/lib/xlsx-io"

// 名前は user.name ?? user.email。メールアドレスで代わりに出しているときは name_is_email が true
export type ReportName = { name: string; name_is_email: boolean }

export type ReportPrizeVoter = ReportName & {
  lottery_no: number | null // エントリーがない票は null
  votes: number             // この景品に入れた票数
}

export type ReportPrize = {
  prize_no: number
  name: string
  model_no: string | null
  description: string | null
  url: string | null
  price: number | null       // 幹事だけに見せる
  vote_total: number
  voters: ReportPrizeVoter[] // くじ番号順
}

export type ReportVoter = ReportName & {
  lottery_no: number | null
  is_member: boolean                                         // 会員フラグ（エントリー後に外された人は false）
  votes: { prize_no: number; name: string; count: number }[] // 景品の番号順
  vote_total: number
}

export type ReportNotEntered = ReportName & {
  furigana: string
  department: string | null
}

export type MidoriReport = {
  sample: boolean
  event: { year: number; title: string; votes_per_user: number } | null
  prizes: ReportPrize[]           // 景品の番号順
  voters: ReportVoter[]           // エントリー済みの人（と、エントリーのない投票者）。くじ番号順
  entry_count: number
  not_entered: ReportNotEntered[] // 会員フラグがあり、エントリーしていない人。ふりがな順
}

// 組み立ての元になる行（DBから、またはサンプル）
export type ReportRaw = {
  event: { year: number; title: string; votes_per_user: number }
  prizes: { id: string; prize_no: number; name: string; model_no: string | null; description: string | null; url: string | null; price: number | null }[]
  users: { id: string; name: string | null; email: string; is_member: boolean }[] // エントリーした人と、投票した人
  entries: { user_id: string; lottery_no: number }[]
  votes: { user_id: string; prize_id: string }[]
  not_entered: { name: string | null; email: string; furigana: string; department: string | null }[]
}

export const reportName = (u: { name: string | null; email: string }): ReportName =>
  ({ name: u.name ?? u.email, name_is_email: u.name == null })

// くじ番号順（番号のない人は最後）、同じなら名前順
const byLottery = (a: { lottery_no: number | null; name: string }, b: { lottery_no: number | null; name: string }) => {
  if (a.lottery_no !== b.lottery_no) {
    if (a.lottery_no === null) return 1
    if (b.lottery_no === null) return -1
    return a.lottery_no - b.lottery_no
  }
  return a.name.localeCompare(b.name, "ja")
}

export function buildMidoriReport(raw: ReportRaw, sample = false): MidoriReport {
  const lotteryMap = new Map(raw.entries.map((e) => [e.user_id, e.lottery_no]))
  const userMap = new Map(raw.users.map((u) => [u.id, u]))
  const prizeMap = new Map(raw.prizes.map((p) => [p.id, p]))

  // 人ごと・景品ごとの票数
  const countByUser = new Map<string, Map<string, number>>()
  const countByPrize = new Map<string, Map<string, number>>()
  for (const v of raw.votes) {
    const u = countByUser.get(v.user_id) ?? new Map<string, number>()
    u.set(v.prize_id, (u.get(v.prize_id) ?? 0) + 1)
    countByUser.set(v.user_id, u)
    const p = countByPrize.get(v.prize_id) ?? new Map<string, number>()
    p.set(v.user_id, (p.get(v.user_id) ?? 0) + 1)
    countByPrize.set(v.prize_id, p)
  }

  const prizes: ReportPrize[] = [...raw.prizes]
    .sort((a, b) => a.prize_no - b.prize_no)
    .map((p) => {
      const voters: ReportPrizeVoter[] = []
      for (const [userId, votes] of countByPrize.get(p.id) ?? []) {
        const u = userMap.get(userId)
        if (!u) continue
        voters.push({ ...reportName(u), lottery_no: lotteryMap.get(userId) ?? null, votes })
      }
      voters.sort(byLottery)
      return {
        prize_no: p.prize_no, name: p.name, model_no: p.model_no, description: p.description, url: p.url, price: p.price,
        vote_total: voters.reduce((s, v) => s + v.votes, 0),
        voters,
      }
    })

  const voterIds = new Set([...raw.entries.map((e) => e.user_id), ...countByUser.keys()])
  const voters: ReportVoter[] = []
  for (const id of voterIds) {
    const u = userMap.get(id)
    if (!u) continue
    const votes = [...(countByUser.get(id) ?? [])]
      .map(([prizeId, count]) => ({ prize: prizeMap.get(prizeId), count }))
      .filter((x): x is { prize: ReportRaw["prizes"][number]; count: number } => !!x.prize)
      .sort((a, b) => a.prize.prize_no - b.prize.prize_no)
      .map(({ prize, count }) => ({ prize_no: prize.prize_no, name: prize.name, count }))
    voters.push({
      ...reportName(u),
      lottery_no: lotteryMap.get(id) ?? null,
      is_member: u.is_member,
      votes,
      vote_total: votes.reduce((s, v) => s + v.count, 0),
    })
  }
  voters.sort(byLottery)

  const notEntered: ReportNotEntered[] = raw.not_entered
    .map((u) => ({ ...reportName(u), furigana: u.furigana, department: u.department }))
    .sort((a, b) => (a.furigana || a.name).localeCompare(b.furigana || b.name, "ja"))

  return {
    sample,
    event: raw.event,
    prizes,
    voters,
    entry_count: raw.entries.length,
    not_entered: notEntered,
  }
}

// 投票した景品の表示：「No.1 電気ケトル ×2、No.2 ワイヤレスイヤホン」
export const votesLabel = (votes: ReportVoter["votes"]): string =>
  votes.map((v) => `No.${v.prize_no} ${v.name}${v.count > 1 ? ` ×${v.count}` : ""}`).join("、")

export const EMAIL_NAME_NOTE = "メールアドレス（氏名未登録）"
const note = (n: ReportName) => (n.name_is_email ? EMAIL_NAME_NOTE : "")

// Excel の4シート（見出しと行）
export function reportSheets(r: MidoriReport): XlsxSheetData[] {
  return [
    {
      name: "景品詳細",
      headers: ["景品番号", "名前", "型番", "内容", "リンク", "価格", "票の合計"],
      rows: r.prizes.map((p) => [p.prize_no, p.name, p.model_no ?? "", p.description ?? "", p.url ?? "", p.price ?? "", p.vote_total]),
    },
    {
      name: "投票明細",
      headers: ["くじ番号", "名前", "投票した景品", "票数", "備考"],
      rows: r.voters.map((v) => [
        v.lottery_no ?? "", v.name, v.votes.length > 0 ? votesLabel(v.votes) : "未投票", v.vote_total,
        [note(v), v.is_member ? "" : "会員フラグなし"].filter(Boolean).join("、"),
      ]),
    },
    {
      name: "景品別",
      headers: ["景品番号", "景品名", "くじ番号", "名前", "票数", "備考"],
      rows: r.prizes.flatMap((p) =>
        p.voters.length === 0
          ? [[p.prize_no, p.name, "", "", 0, "投票なし"]]
          : p.voters.map((v) => [p.prize_no, p.name, v.lottery_no ?? "", v.name, v.votes, note(v)]),
      ),
    },
    {
      name: "未エントリー",
      headers: ["名前", "ふりがな", "部署", "備考"],
      rows: r.not_entered.map((u) => [u.name, u.furigana, u.department ?? "", note(u)]),
    },
  ]
}

// サンプル表示用のダミー。毎回同じ内容。くじ印刷のサンプル（midori-lottery.ts）と同じ12人・3景品・票の配分に、
// 未投票の人（名前がメールアドレス）を1人と、未エントリーの会員を3人足したもの
export function sampleMidoriReport(): MidoriReport {
  const names = [
    "山田 太郎", "佐藤 花子", "鈴木 一郎", "高橋 美咲", "田中 健太", "伊藤 由美",
    "渡辺 翔", "中村 明子", "小林 大輔", "加藤 さくら", "吉田 誠", "山本 恵",
  ]
  const votes: number[][] = [
    [1, 1, 2], [2], [1, 2], [1], [2, 2, 2], [1, 2],
    [1, 1], [2], [1, 2, 2], [1, 1, 1], [2, 1], [1],
  ]
  const users: ReportRaw["users"] = [
    ...names.map((name, i) => ({ id: `u${i + 1}`, name, email: `sample${i + 1}@example.com`, is_member: true })),
    { id: "u13", name: null, email: "sample13@example.com", is_member: true },
  ]
  const raw: ReportRaw = {
    event: { year: 2026, title: "【サンプル】みどり会 納会 景品投票", votes_per_user: 3 },
    prizes: [
      { id: "p1", prize_no: 1, name: "【サンプル】電気ケトル", model_no: "KT-100", description: "容量1.0L。\n空だき防止つき。", url: "https://example.com/kettle", price: 4980 },
      { id: "p2", prize_no: 2, name: "【サンプル】ワイヤレスイヤホン", model_no: "WE-200", description: "ノイズキャンセリング対応。", url: "https://example.com/earphones", price: 12800 },
      { id: "p3", prize_no: 3, name: "【サンプル】カタログギフト", model_no: null, description: null, url: null, price: 10000 },
    ],
    users,
    entries: users.map((u, i) => ({ user_id: u.id, lottery_no: i + 1 })),
    votes: votes.flatMap((list, i) => list.map((no) => ({ user_id: `u${i + 1}`, prize_id: `p${no}` }))),
    not_entered: [
      { name: "井上 修", email: "sample21@example.com", furigana: "いのうえ おさむ", department: "【サンプル】営業部" },
      { name: "木村 優子", email: "sample22@example.com", furigana: "きむら ゆうこ", department: "【サンプル】製造部" },
      { name: null, email: "sample23@example.com", furigana: "", department: null },
    ],
  }
  return buildMidoriReport(raw, true)
}
