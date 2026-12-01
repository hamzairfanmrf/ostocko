-- CreateEnum
CREATE TYPE "PriceCheckStatus" AS ENUM ('PROCESSING', 'COMPLETED', 'FAILED');

-- AlterTable
ALTER TABLE "price_checks" ADD COLUMN     "errorMessage" TEXT,
ADD COLUMN     "ocrRequestId" TEXT,
ADD COLUMN     "rfqId" TEXT,
ADD COLUMN     "status" "PriceCheckStatus" NOT NULL DEFAULT 'COMPLETED';

-- CreateIndex
CREATE UNIQUE INDEX "price_checks_ocrRequestId_key" ON "price_checks"("ocrRequestId");
