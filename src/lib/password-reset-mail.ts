import nodemailer from "nodemailer"

// 経理精算のメール（src/lib/accounting-slip-mail.ts）と同じ送信元・設定
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT ?? "465"),
  secure: true,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
  // DBのトランザクションの中で送るので、メールサーバーが応答しないときは早めに諦める（標準は最長10分）
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
})

const LOGIN_URL = "https://japansleevesystem.com/login"

// 仮パスワードのお知らせ。送れなかったら例外を投げる（呼び出し側で、パスワードの変更を戻すため）。
// 仮パスワードは、本文にだけ入れる。ログには出さない
export async function sendTemporaryPasswordMail(to: string, temporaryPassword: string) {
  const text = [
    "Japan Sleeve System のログイン用パスワードをお送りします。",
    "",
    "このメールアドレスと、次のパスワードでログインしてください。",
    `パスワード：${temporaryPassword}`,
    LOGIN_URL,
    "",
    "このメールの送信により、以前のパスワードは使えなくなりました。",
    "",
    "パスワードの変更が必要なときは、システム管理者に連絡してください。",
    "このメールに心当たりがないときも、システム管理者に連絡してください。",
  ].join("\n")
  await transporter.sendMail({
    from: `Japan Sleeve <${process.env.SMTP_FROM}>`,
    to,
    subject: "【Japan Sleeve System】ログイン用パスワードのお知らせ",
    text,
  })
}
