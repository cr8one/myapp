-- AlterTable
ALTER TABLE "User" ADD COLUMN     "midori_member" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "midori_organizer" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "t_midori_events" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "vote_start_at" TIMESTAMP(3) NOT NULL,
    "vote_end_at" TIMESTAMP(3) NOT NULL,
    "votes_per_user" INTEGER NOT NULL DEFAULT 3,
    "next_lottery_no" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "t_midori_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "t_midori_entries" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "lottery_no" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "t_midori_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "t_midori_prizes" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "prize_no" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "model_no" TEXT,
    "description" TEXT,
    "url" TEXT,
    "price" INTEGER,
    "image_key" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "t_midori_prizes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "t_midori_votes" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "prize_id" TEXT NOT NULL,
    "slot" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "t_midori_votes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "t_midori_events_year_key" ON "t_midori_events"("year");

-- CreateIndex
CREATE UNIQUE INDEX "t_midori_entries_event_id_user_id_key" ON "t_midori_entries"("event_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "t_midori_entries_event_id_lottery_no_key" ON "t_midori_entries"("event_id", "lottery_no");

-- CreateIndex
CREATE UNIQUE INDEX "t_midori_prizes_event_id_prize_no_key" ON "t_midori_prizes"("event_id", "prize_no");

-- CreateIndex
CREATE INDEX "t_midori_votes_prize_id_idx" ON "t_midori_votes"("prize_id");

-- CreateIndex
CREATE UNIQUE INDEX "t_midori_votes_event_id_user_id_slot_key" ON "t_midori_votes"("event_id", "user_id", "slot");

-- AddForeignKey
ALTER TABLE "t_midori_entries" ADD CONSTRAINT "t_midori_entries_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "t_midori_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "t_midori_entries" ADD CONSTRAINT "t_midori_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "t_midori_prizes" ADD CONSTRAINT "t_midori_prizes_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "t_midori_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "t_midori_votes" ADD CONSTRAINT "t_midori_votes_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "t_midori_events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "t_midori_votes" ADD CONSTRAINT "t_midori_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "t_midori_votes" ADD CONSTRAINT "t_midori_votes_prize_id_fkey" FOREIGN KEY ("prize_id") REFERENCES "t_midori_prizes"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- 携帯メニューに「みどり会」を出す（再実行しても安全）
INSERT INTO "m_mobile_service_settings" ("service_key", "enabled", "updated_at")
VALUES ('midori', true, CURRENT_TIMESTAMP)
ON CONFLICT ("service_key") DO NOTHING;
