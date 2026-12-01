-- CreateEnum
CREATE TYPE "RfqType" AS ENUM ('STANDARD', 'URGENT');

-- AlterTable
ALTER TABLE "rfqs" ADD COLUMN     "maxQuotations" INTEGER,
ADD COLUMN     "type" "RfqType" NOT NULL DEFAULT 'STANDARD';

-- CreateIndex
CREATE INDEX "rfqs_organizationId_type_deletedAt_idx" ON "rfqs"("organizationId", "type", "deletedAt");
