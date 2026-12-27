import { NextResponse } from "next/server"
import { requireMidoriOrganizer, getCurrentEvent } from "@/lib/midori"
import { imageContentType, newPrizeImageKey, presignPrizeImageUpload } from "@/lib/midori-storage"

// みどり会：景品画像のアップロード用の署名付きURL（幹事）。
// 画面は、返った url に画像を PUT し、key を景品の image_key として保存する。
// 注意：ステージングの S3 は読み取り専用のため、PUT は失敗する（本番でだけ試せる）
export async function POST(req: Request) {
  const { denied } = await requireMidoriOrganizer()
  if (denied) return denied

  const event = await getCurrentEvent()
  if (!event) return NextResponse.json({ error: "先に年度の設定を登録してください" }, { status: 400 })

  const b = await req.json().catch(() => null)
  const filename = typeof b?.filename === "string" ? b.filename.trim() : ""
  if (!filename || !imageContentType(filename)) {
    return NextResponse.json({ error: "PNG・JPEG・WebP の画像を選択してください" }, { status: 400 })
  }

  const key = newPrizeImageKey(event.year, filename)
  const url = await presignPrizeImageUpload(key)
  return NextResponse.json({ url, key })
}
