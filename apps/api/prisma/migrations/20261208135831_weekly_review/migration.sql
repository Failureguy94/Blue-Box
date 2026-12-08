-- CreateEnum
CREATE TYPE "WeeklyReviewDecision" AS ENUM ('CONTINUE', 'END');

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'WEEKLY_SUMMARY';

-- AlterEnum
ALTER TYPE "PactEventType" ADD VALUE 'WEEK_COMPLETED';

-- CreateTable
CREATE TABLE "weekly_reviews" (
    "id" TEXT NOT NULL,
    "pactId" TEXT NOT NULL,
    "weekIndex" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "decision" "WeeklyReviewDecision" NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "weekly_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "weekly_reviews_pactId_weekIndex_userId_key" ON "weekly_reviews"("pactId", "weekIndex", "userId");

-- AddForeignKey
ALTER TABLE "weekly_reviews" ADD CONSTRAINT "weekly_reviews_pactId_fkey" FOREIGN KEY ("pactId") REFERENCES "pacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "weekly_reviews" ADD CONSTRAINT "weekly_reviews_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
