import { NextResponse, after } from "next/server"
import { randomInt } from "crypto"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { sendTemporaryPasswordMail } from "@/lib/password-reset-mail"

// 初めての方・パスワードを忘れた方：仮パスワードをメールで送る（ログイン不要のAPI）。
// 登録の有無を外から探れないよう、入力が正しくても正しくなくても、いつも同じ応答をすぐに返し、
// 実際の処理は、応答のあとで行う（after）。応答の時間でも、有無が分からないようにするため

const MAX_EMAIL_LENGTH = 254
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const INTERVAL_MS = 10 * 60 * 1000 // 同じ人への再設定は、10分に1回まで
const AUDIT_LABEL = "パスワード再設定（メール）"

// 紛らわしい文字（0・O・1・l・I）を除いた文字
const PASSWORD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789"
const PASSWORD_LENGTH = 12

function generateTemporaryPassword(): string {
  let s = ""
  for (let i = 0; i < PASSWORD_LENGTH; i++) s += PASSWORD_CHARS[randomInt(PASSWORD_CHARS.length)]
  return s
}

async function resetPassword(email: string) {
  // 大文字・小文字を区別せずに探す。ちょうど1人で、role が USER のときだけ（ADMIN は対象外）
  const users = await prisma.user.findMany({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, email: true, role: true },
    take: 2,
  })
  if (users.length !== 1) return
  const user = users[0]
  if (user.role !== "USER") return

  const temporaryPassword = generateTemporaryPassword()
  const hashed = await bcrypt.hash(temporaryPassword, 10)

  // ユーザーの行をロックし、10分以内の再設定がなければ、保存・記録・送信を1つのトランザクションで行う。
  // メールが送れなかったら、例外でロールバックする（パスワードだけが変わって、ログインできなくなるのを防ぐ）
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`
    const recent = await tx.auditLog.findFirst({
      where: {
        targetModel: "User",
        targetId: user.id,
        targetLabel: AUDIT_LABEL,
        createdAt: { gte: new Date(Date.now() - INTERVAL_MS) },
      },
      select: { id: true },
    })
    if (recent) return

    await tx.user.update({ where: { id: user.id }, data: { password: hashed } })
    // 監査ログには、誰の・いつだけを残す（仮パスワードの中身は残さない）
    await tx.auditLog.create({
      data: {
        userId: null,
        service: "masters-users",
        action: "UPDATE",
        targetModel: "User",
        targetId: user.id,
        targetLabel: AUDIT_LABEL,
        diff: JSON.stringify({ before: { password: "（非表示）" }, after: { password: "（再設定）" } }),
      },
    })
    await sendTemporaryPasswordMail(user.email, temporaryPassword)
  }, { maxWait: 10000, timeout: 60000 })
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const raw = (body as { email?: unknown } | null)?.email
  const email = typeof raw === "string" ? raw.trim() : ""

  if (email.length > 0 && email.length <= MAX_EMAIL_LENGTH && EMAIL_PATTERN.test(email)) {
    after(async () => {
      try {
        await resetPassword(email)
      } catch (e) {
        // エラーの種類だけを残す（メールアドレス・パスワードは出さない）
        const err = e as { name?: string; code?: string }
        console.error("パスワード再設定の処理エラー:", err?.name ?? "Error", err?.code ?? "")
      }
    })
  }

  // 登録の有無・ADMIN・回数の制限・入力の誤りにかかわらず、同じ応答
  return NextResponse.json({ ok: true })
}
