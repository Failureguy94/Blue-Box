-- CreateEnum
CREATE TYPE "PlanTaskKind" AS ENUM ('CHAPTERS', 'QUESTIONS', 'PAGES', 'LECTURES', 'MOCK_TEST', 'REVISION');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PactEventType" ADD VALUE 'PLAN_SET';
ALTER TYPE "PactEventType" ADD VALUE 'PLAN_TASK_DONE';

-- CreateTable
CREATE TABLE "daily_plan_tasks" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "pactId" TEXT,
    "date" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "subject" VARCHAR(30) NOT NULL,
    "kind" "PlanTaskKind" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "daily_plan_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "daily_plan_tasks_userId_date_idx" ON "daily_plan_tasks"("userId", "date");

-- AddForeignKey
ALTER TABLE "daily_plan_tasks" ADD CONSTRAINT "daily_plan_tasks_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
