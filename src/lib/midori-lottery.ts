// みどり会：くじ印刷のデータ。サーバー（API）と画面（"use client"）の両方で使う。prisma を import しないこと

export type LotteryTicket = {
  lottery_no: number | null // くじ番号（エントリーがない票は null）
  name: string              // 投票者の名前
}

export type LotteryPrize = {
  prize_no: number
  name: string
  vote_total: number        // 票の合計（＝くじの枚数）
  tickets: LotteryTicket[]  // 投票1件につき1枚。くじ番号順
}

export type LotteryData = {
  sample: boolean
  event: { year: number; title: string } | null
  prizes: LotteryPrize[]    // 景品の番号順
}

// サンプル表示用のダミー：会員12人、景品3つ（うち1つは票が0件）、1人1〜3票。毎回同じ内容
export function sampleLotteryData(): LotteryData {
  const names = [
    "山田 太郎", "佐藤 花子", "鈴木 一郎", "高橋 美咲", "田中 健太", "伊藤 由美",
    "渡辺 翔", "中村 明子", "小林 大輔", "加藤 さくら", "吉田 誠", "山本 恵",
  ]
  const prizes = [
    { prize_no: 1, name: "【サンプル】電気ケトル" },
    { prize_no: 2, name: "【サンプル】ワイヤレスイヤホン" },
    { prize_no: 3, name: "【サンプル】カタログギフト" },
  ]
  // 人ごとの票（景品番号の並び）。1〜3票。景品3は0件
  const votes: number[][] = [
    [1, 1, 2], [2], [1, 2], [1], [2, 2, 2], [1, 2],
    [1, 1], [2], [1, 2, 2], [1, 1, 1], [2, 1], [1],
  ]
  return {
    sample: true,
    event: { year: 2026, title: "【サンプル】みどり会 納会 景品投票" },
    prizes: prizes.map((p) => {
      const tickets: LotteryTicket[] = []
      votes.forEach((list, i) => {
        for (const no of list) if (no === p.prize_no) tickets.push({ lottery_no: i + 1, name: names[i] })
      })
      return { ...p, vote_total: tickets.length, tickets }
    }),
  }
}
