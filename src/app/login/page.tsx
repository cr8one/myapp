"use client"
import { useState, useEffect } from "react"

export default function LoginPage() {
  const [csrfToken, setCsrfToken] = useState("")
  const [error, setError] = useState("")
  const [mounted, setMounted] = useState(false)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    fetch("/api/auth/csrf")
      .then(r => r.json())
      .then(d => setCsrfToken(d.csrfToken))
    const params = new URLSearchParams(window.location.search)
    if (params.get("error"))
      setError("メールアドレスまたはパスワードが正しくありません")
    setTimeout(() => setMounted(true), 150)
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden" style={{ background: "#ffffff" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@300;400;500&display=swap');

        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .form-in {
          animation: fadeUp 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .input-field {
          width: 100%;
          padding: 10px 14px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          color: #1a2640;
          font-size: 0.875rem;
          font-family: 'DM Sans', sans-serif;
          transition: border-color 0.2s, box-shadow 0.2s;
          outline: none;
        }
        .input-field::placeholder { color: #c0ccd8; }
        .input-field:focus {
          border-color: #93b4d4;
          box-shadow: 0 0 0 3px rgba(100,160,220,0.1);
        }
        .submit-btn {
          width: 100%;
          padding: 11px;
          background: #1e3a5f;
          border: none;
          border-radius: 8px;
          color: #ffffff;
          font-size: 0.875rem;
          font-weight: 500;
          font-family: 'DM Sans', sans-serif;
          letter-spacing: 0.03em;
          cursor: pointer;
          transition: all 0.2s;
        }
        .submit-btn:hover { background: #16304f; }
        .submit-btn:disabled { opacity: 0.6; cursor: not-allowed; }
      `}</style>

      {/* ログインカード */}
      <div
        className={`relative ${mounted ? "form-in" : "opacity-0"}`}
        style={{ zIndex: 10, width: "100%", maxWidth: "400px", padding: "0 16px" }}
      >
        <div
          style={{
            background: "rgba(255,255,255,0.93)",
            border: "1px solid rgba(200,215,230,0.7)",
            borderRadius: "18px",
            padding: "44px 44px 36px",
            boxShadow:
              "0 8px 40px rgba(80,120,160,0.10), 0 1px 4px rgba(80,120,160,0.06)",
            backdropFilter: "blur(16px)",
          }}
        >
          {/* タイトル */}
          <div style={{ marginBottom: 32 }}>
            <h1
              style={{
                fontFamily: "'DM Serif Display', serif",
                fontSize: "1.5rem",
                fontWeight: 400,
                color: "#0f1e35",
                lineHeight: 1.2,
                letterSpacing: "-0.01em",
                marginBottom: 8,
              }}
            >
              Japan Sleeve System
            </h1>
            <p
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: "0.75rem",
                fontWeight: 300,
                color: "#8a9ab0",
                letterSpacing: "0.06em",
              }}
            >
              Sign in to continue
            </p>
          </div>

          {/* アクセントライン */}
          <div style={{ height: 1, background: "#e8eef4", marginBottom: 28 }} />

          {/* ログインフォーム */}
          <form
            method="POST"
            action="/api/auth/callback/credentials"
            onSubmit={() => setLoading(true)}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <input type="hidden" name="csrfToken" value={csrfToken} />
            <input type="hidden" name="callbackUrl" value="/dashboard" />

            <div>
              <label
                style={{
                  display: "block",
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: "0.68rem",
                  fontWeight: 500,
                  color: "#7a8a9a",
                  marginBottom: 6,
                  letterSpacing: "0.06em",
                }}
              >
                EMAIL
              </label>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                placeholder="your@email.com"
                className="input-field"
              />
            </div>

            <div>
              <label
                style={{
                  display: "block",
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: "0.68rem",
                  fontWeight: 500,
                  color: "#7a8a9a",
                  marginBottom: 6,
                  letterSpacing: "0.06em",
                }}
              >
                PASSWORD
              </label>
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                placeholder="••••••••"
                className="input-field"
              />
            </div>

            {error && (
              <div
                style={{
                  padding: "9px 12px",
                  background: "#fff5f5",
                  border: "1px solid #fecaca",
                  borderRadius: 8,
                  fontFamily: "'DM Sans', sans-serif",
                  fontSize: "0.75rem",
                  color: "#ef4444",
                }}
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="submit-btn"
              style={{ marginTop: 6 }}
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8v8z"
                    />
                  </svg>
                  Signing in...
                </span>
              ) : (
                "Sign in"
              )}
            </button>
          </form>

          <p style={{ textAlign: "center", marginTop: 16 }}>
            <a href="/forgot-password" style={{ fontSize: "0.75rem", color: "#7a8a9a", textDecoration: "underline" }}>
              初めての方・パスワードを忘れた方はこちら
            </a>
          </p>

          <p
            style={{
              fontFamily: "'DM Sans', sans-serif",
              textAlign: "center",
              fontSize: "0.6rem",
              color: "#c8d4e0",
              marginTop: 24,
              letterSpacing: "0.04em",
            }}
          >
            © 2026 Japan Sleeve Co., Ltd.
          </p>
        </div>
      </div>
    </div>
  )
}
