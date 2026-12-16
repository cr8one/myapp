import { S3Client, GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { randomUUID } from "crypto"
import { safeFileName } from "@/lib/accounting-slip-files"

// みどり会の景品画像の保存先（S3）。設定は証憑管理（voucher-storage.ts）と同じ
// 注意：ステージングの S3 は本番バケットの読み取り専用（アップロードは本番でしか試せない）
export const midoriS3 = new S3Client({
  region: "ap-northeast-1",
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
})
export const MIDORI_BUCKET = "japan-sleeve-system-files-936533876784"
export const MIDORI_KEY_PREFIX = "midori/"

// 景品画像として受け付ける拡張子と、その Content-Type
const IMAGE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
}
export const MIDORI_IMAGE_EXTENSIONS = Object.keys(IMAGE_TYPES)

export function imageContentType(fileName: string): string | null {
  const i = fileName.lastIndexOf(".")
  const ext = i >= 0 ? fileName.slice(i + 1).toLowerCase() : ""
  return IMAGE_TYPES[ext] ?? null
}

// みどり会のキーか（プレフィックスと「..」を検査する）
export function isMidoriKey(key: unknown): key is string {
  return typeof key === "string" && key.startsWith(MIDORI_KEY_PREFIX) && !key.includes("..")
}

// 景品画像のキー。推測できない乱数を入れる：midori/<年>/<乱数>_<ファイル名>
export function newPrizeImageKey(year: number, fileName: string): string {
  return `${MIDORI_KEY_PREFIX}${year}/${randomUUID()}_${safeFileName(fileName)}`
}

// アップロード用の署名付きURL（5分）。証憑管理（/api/voucher/presign）と同じく、ContentType は署名に含めない
export async function presignPrizeImageUpload(key: string): Promise<string> {
  return getSignedUrl(midoriS3, new PutObjectCommand({ Bucket: MIDORI_BUCKET, Key: key }), { expiresIn: 300 })
}

// 表示用の署名付きURL（1時間）。キーがなければ null
export async function signedPrizeImageUrl(key: string | null | undefined): Promise<string | null> {
  if (!isMidoriKey(key)) return null
  return getSignedUrl(midoriS3, new GetObjectCommand({ Bucket: MIDORI_BUCKET, Key: key }), { expiresIn: 3600 })
}
