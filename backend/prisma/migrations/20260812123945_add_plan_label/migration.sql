-- CreateEnum
CREATE TYPE "PlanLabel" AS ENUM ('BASIC', 'PRO', 'ENTERPRISE');

-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "label" "PlanLabel";

-- CreateIndex
CREATE INDEX "plans_label_idx" ON "plans"("label");
