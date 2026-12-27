"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

// 初めての方・パスワードを忘れた方：メールアドレスを入れると、仮パスワードをメールで送る。
// 登録の有無を外から探れないよう、結果はいつも同じ文面にする（デザインは別の作業）
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim()) return
    setSending(true)
    try {
      await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      })
    } catch {
      // 失敗しても、同じ文面を出す
    }
    setSending(false)
    setDone(true)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-sm bg-white border rounded-xl p-6 space-y-4">
        <h1 className="text-lg font-bold">初めての方・パスワードを忘れた方</h1>
        {done ? (
          <>
            <p className="text-sm">登録があれば、メールを送りました。</p>
            <p className="text-xs text-gray-500">
              メールに書かれたパスワードで、ログインしてください。数分たってもメールが届かないときは、システム管理者に連絡してください。
            </p>
          </>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <p className="text-xs text-gray-500">
              登録されているメールアドレスを入れてください。ログイン用のパスワードを、メールでお送りします。このメールを送ると、以前のパスワードは使えなくなります。
            </p>
            <div className="space-y-1">
              <Label htmlFor="email">メールアドレス</Label>
              <Input id="email" type="email" maxLength={254} required autoComplete="off"
                value={email} onChange={e => setEmail(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={sending}>{sending ? "送信中..." : "送信する"}</Button>
          </form>
        )}
        <p className="text-center">
          <a href="/login" className="text-sm text-gray-600 underline">ログイン画面に戻る</a>
        </p>
      </div>
    </div>
  )
}
