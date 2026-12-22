import { prisma } from "@/lib/prisma"
import { getSessionUser } from "@/lib/permissions"
import { periodOf } from "@/lib/midori-shared"
import { buildMidoriReport, type MidoriReport, type ReportRaw } from "@/lib/midori-report"

// みどり会（納会）の景品投票：権限の判定・年度の取得・くじ番号の採番・投票の置き換え
// 画面からも使う部品（期間・JST）は midori-shared.ts にある

export type MidoriUser = {
  id: string
  name: string | null
  isMember: boolean     // みどり会会員（エントリー・投票できる）
  isOrganizer: boolean  // みどり会幹事、またはシステム管理者
  canView: boolean      // 投票画面を開ける（会員か幹事）
}

function toMidoriUser(u: { id: string; name: string | null; role: string; midoriMember: boolean; midoriOrganizer: boolean }): MidoriUser {
  const isMember = u.midoriMember === true
  const isOrganizer = u.midoriOrganizer === true || u.role === "ADMIN"
  return { id: u.id, name: u.name, isMember, isOrganizer, canView: isMember || isOrganizer }
}

// ログイン中のユーザーの、みどり会の立場。ログインしていなければ null
export async function getMidoriUser(): Promise<MidoriUser | null> {
  const user = await getSessionUser()
  if (!user) return null
  return toMidoriUser(user)
}

// サイドバー・ダッシュボード用：そのユーザーに「みどり会」のリンクを出すか
export async function canViewMidoriFor(userId: string): Promise<boolean> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true, midoriMember: true, midoriOrganizer: true },
  })
  return u ? toMidoriUser(u).canView : false
}

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), { status, headers: { "Content-Type": "application/json" } })
}

// API の先頭で使う。会員か幹事でなければ、エラーの Response を返す
export async function requireMidoriView(): Promise<{ user: MidoriUser; denied: null } | { user: null; denied: Response }> {
  const user = await getMidoriUser()
  if (!user) return { user: null, denied: jsonError("Unauthorized", 401) }
  if (!user.canView) return { user: null, denied: jsonError("みどり会会員のみ利用できます", 403) }
  return { user, denied: null }
}

// API の先頭で使う。幹事（またはシステム管理者）でなければ、エラーの Response を返す
export async function requireMidoriOrganizer(): Promise<{ user: MidoriUser; denied: null } | { user: null; denied: Response }> {
  const user = await getMidoriUser()
  if (!user) return { user: null, denied: jsonError("Unauthorized", 401) }
  if (!user.isOrganizer) return { user: null, denied: jsonError("みどり会幹事のみ操作できます", 403) }
  return { user, denied: null }
}

// 今の年度：登録されている中で、いちばん新しい年度（締切後も、結果を見られるように）
export async function getCurrentEvent() {
  return prisma.midoriEvent.findFirst({ orderBy: { year: "desc" } })
}

type EventLike = { id: string; vote_start_at: Date; vote_end_at: Date; votes_per_user: number }

const isUniqueViolation = (e: unknown) => (e as { code?: string })?.code === "P2002"

export type EntryResult =
  | { ok: true; lottery_no: number; created: boolean }
  | { ok: false; error: string; status: number }

// エントリー（くじ番号の発行）。会員で、投票期間の中だけ。すでにエントリー済みなら、その番号を返す。
// 年度の行の next_lottery_no を増やす update が行ロックになり、同時に押されても番号は重ならない。
// 同じ人の二重押しは (event_id, user_id) の一意制約で P2002 になり、トランザクションごと戻る（番号は欠けない）
export async function createEntry(event: EventLike, user: MidoriUser): Promise<EntryResult> {
  if (!user.isMember) return { ok: false, error: "みどり会会員のみエントリーできます", status: 403 }

  const existing = await prisma.midoriEntry.findUnique({
    where: { event_id_user_id: { event_id: event.id, user_id: user.id } },
  })
  if (existing) return { ok: true, lottery_no: existing.lottery_no, created: false }

  if (periodOf(event.vote_start_at, event.vote_end_at) !== "open") {
    return { ok: false, error: "エントリーは投票期間の中だけできます", status: 400 }
  }

  try {
    const entry = await prisma.$transaction(async (tx) => {
      const claimed = await tx.midoriEvent.update({
        where: { id: event.id },
        data: { next_lottery_no: { increment: 1 } },
        select: { next_lottery_no: true },
      })
      return tx.midoriEntry.create({
        data: { event_id: event.id, user_id: user.id, lottery_no: claimed.next_lottery_no - 1 },
      })
    })
    return { ok: true, lottery_no: entry.lottery_no, created: true }
  } catch (e) {
    if (!isUniqueViolation(e)) throw e
    // 同じ人が同時に押した：先に入った方の番号を返す
    const again = await prisma.midoriEntry.findUnique({
      where: { event_id_user_id: { event_id: event.id, user_id: user.id } },
    })
    if (again) return { ok: true, lottery_no: again.lottery_no, created: false }
    return { ok: false, error: "もう一度お試しください", status: 409 }
  }
}

export type VoteResult =
  | { ok: true; prize_ids: string[] }
  | { ok: false; error: string; status: number }

// 自分の票を、送られた配分で丸ごと置き換える（同じ景品IDの重複は可。空配列で全部取り消し）。
// 1票が1行。slot（1〜votes_per_user）の一意制約で、同時に送られても上限を超えない
export async function replaceVotes(event: EventLike, user: MidoriUser, prizeIds: unknown): Promise<VoteResult> {
  if (!user.isMember) return { ok: false, error: "みどり会会員のみ投票できます", status: 403 }
  if (!Array.isArray(prizeIds) || !prizeIds.every((p) => typeof p === "string" && p !== "")) {
    return { ok: false, error: "投票の内容が正しくありません", status: 400 }
  }
  const ids = prizeIds as string[]
  if (ids.length > event.votes_per_user) {
    return { ok: false, error: `投票は1人${event.votes_per_user}票までです`, status: 400 }
  }
  if (periodOf(event.vote_start_at, event.vote_end_at) !== "open") {
    return { ok: false, error: "投票期間ではありません", status: 400 }
  }
  const entry = await prisma.midoriEntry.findUnique({
    where: { event_id_user_id: { event_id: event.id, user_id: user.id } },
    select: { id: true },
  })
  if (!entry) return { ok: false, error: "先にエントリーしてください", status: 400 }

  const unique = [...new Set(ids)]
  if (unique.length > 0) {
    const found = await prisma.midoriPrize.count({ where: { event_id: event.id, id: { in: unique } } })
    if (found !== unique.length) return { ok: false, error: "景品が見つかりません。画面を読み込み直してください", status: 400 }
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.midoriVote.deleteMany({ where: { event_id: event.id, user_id: user.id } })
      if (ids.length > 0) {
        await tx.midoriVote.createMany({
          data: ids.map((prize_id, i) => ({ event_id: event.id, user_id: user.id, prize_id, slot: i + 1 })),
        })
      }
    })
  } catch (e) {
    if (isUniqueViolation(e)) return { ok: false, error: "同時に操作されました。もう一度お試しください", status: 409 }
    throw e
  }
  return { ok: true, prize_ids: ids }
}

export type PrizeInput = {
  prize_no: number
  name: string
  model_no: string | null
  description: string | null
  url: string | null
  price: number | null
  image_key: string | null
}

const optText = (v: unknown): string | null => {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === "" ? null : s
}

// 景品の入力チェック（登録・編集で共通）。正しくなければ、エラーの文言を返す
export function parsePrizeInput(b: Record<string, unknown>, isImageKey: (k: unknown) => boolean): { ok: true; data: PrizeInput } | { ok: false; error: string } {
  const prizeNo = Number(b.prize_no)
  if (!Number.isInteger(prizeNo) || prizeNo < 1 || prizeNo > 9999) return { ok: false, error: "番号は1〜9999の整数で入力してください" }
  const name = optText(b.name)
  if (!name) return { ok: false, error: "景品名を入力してください" }
  if (name.length > 200) return { ok: false, error: "景品名は200文字以内で入力してください" }
  const url = optText(b.url)
  // href に埋め込むので、http(s) のリンクだけを受け付ける
  if (url && !/^https?:\/\/\S+$/i.test(url)) return { ok: false, error: "リンクは http:// か https:// で始まるURLを入力してください" }
  const priceText = optText(b.price)?.replace(/[,，円¥\s]/g, "") ?? null
  let price: number | null = null
  if (priceText) {
    price = Number(priceText)
    if (!Number.isInteger(price) || price < 0) return { ok: false, error: "価格は0以上の整数で入力してください" }
  }
  const imageKey = optText(b.image_key)
  if (imageKey && !isImageKey(imageKey)) return { ok: false, error: "画像のキーが正しくありません" }
  return {
    ok: true,
    data: {
      prize_no: prizeNo,
      name,
      model_no: optText(b.model_no),
      description: optText(b.description),
      url,
      price,
      image_key: imageKey,
    },
  }
}

// 幹事用の集計（集計画面と、その Excel 出力で共通）。今の年度を読むだけで、書き込まない。
// 未エントリー：会員フラグがあり、この年度のエントリーがない人（フラグを外されたあとでエントリーが残る人は、投票明細の側に載る）
export async function loadMidoriReport(event: { id: string; year: number; title: string; votes_per_user: number }): Promise<MidoriReport> {
  const userSelect = { id: true, name: true, email: true, midoriMember: true } as const
  const [prizes, entries, votes, notEntered] = await Promise.all([
    prisma.midoriPrize.findMany({
      where: { event_id: event.id },
      select: { id: true, prize_no: true, name: true, model_no: true, description: true, url: true, price: true },
    }),
    prisma.midoriEntry.findMany({
      where: { event_id: event.id },
      select: { user_id: true, lottery_no: true, user: { select: userSelect } },
    }),
    prisma.midoriVote.findMany({
      where: { event_id: event.id },
      select: { user_id: true, prize_id: true, user: { select: userSelect } },
    }),
    prisma.user.findMany({
      where: { midoriMember: true, midoriEntries: { none: { event_id: event.id } } },
      select: {
        name: true, email: true, furiganaLastName: true, furiganaFirstName: true,
        departments: { select: { is_primary: true, department: { select: { name: true } } } },
      },
    }),
  ])

  const users = new Map<string, ReportRaw["users"][number]>()
  for (const { user: u } of [...entries, ...votes]) {
    users.set(u.id, { id: u.id, name: u.name, email: u.email, is_member: u.midoriMember })
  }

  return buildMidoriReport({
    event: { year: event.year, title: event.title, votes_per_user: event.votes_per_user },
    prizes,
    users: [...users.values()],
    entries: entries.map((e) => ({ user_id: e.user_id, lottery_no: e.lottery_no })),
    votes: votes.map((v) => ({ user_id: v.user_id, prize_id: v.prize_id })),
    not_entered: notEntered.map((u) => {
      const dept = u.departments.find((d) => d.is_primary) ?? u.departments[0]
      return {
        name: u.name,
        email: u.email,
        furigana: [u.furiganaLastName, u.furiganaFirstName].filter(Boolean).join(" "),
        department: dept?.department.name ?? null,
      }
    }),
  })
}

// 景品のExcel（出力と取り込みで共通）。シート名と列名。画像は含めない
export const PRIZE_SHEET = "景品"
export const PRIZE_COLS = {
  prize_no: "景品番号",
  name: "名前",
  model_no: "型番",
  description: "内容",
  url: "リンク",
  price: "価格",
} as const
