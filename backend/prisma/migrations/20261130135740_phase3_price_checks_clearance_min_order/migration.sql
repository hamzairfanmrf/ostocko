-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "minOrderAmount" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "supplier_products" ADD COLUMN     "clearancePrice" DECIMAL(10,2),
ADD COLUMN     "isClearance" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "price_checks" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fileName" TEXT,
    "currency" TEXT NOT NULL,
    "lineCount" INTEGER NOT NULL,
    "matchedCount" INTEGER NOT NULL,
    "currentTotal" DECIMAL(14,2) NOT NULL,
    "bestTotal" DECIMAL(14,2) NOT NULL,
    "potentialSavings" DECIMAL(14,2) NOT NULL,
    "lines" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "price_checks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "price_checks_organizationId_createdAt_idx" ON "price_checks"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "supplier_products_isClearance_expiryDate_idx" ON "supplier_products"("isClearance", "expiryDate");

-- AddForeignKey
ALTER TABLE "price_checks" ADD CONSTRAINT "price_checks_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
