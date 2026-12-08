-- CreateEnum
CREATE TYPE "NotificationKind" AS ENUM ('STUDY_REMINDER', 'NUDGE_SENT');

-- AlterEnum
ALTER TYPE "PactEventType" ADD VALUE 'NUDGE_SENT';

-- AlterTable
ALTER TABLE "anonymous_profiles" ADD COLUMN     "emailReminders" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "notification_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "NotificationKind" NOT NULL,
    "date" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notification_logs_userId_kind_date_key" ON "notification_logs"("userId", "kind", "date");

-- AddForeignKey
ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
