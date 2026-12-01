-- CreateTable
CREATE TABLE "supplier_catalogs" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "fileName" TEXT,
    "fileUrl" TEXT,
    "mimeType" TEXT,
    "rawText" TEXT,
    "contentHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "ocrRequestId" TEXT,
    "ocrResultText" TEXT,
    "errorMessage" TEXT,
    "queuedAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "confirmedById" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    CONSTRAINT "supplier_catalogs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "supplier_catalogs_ocrRequestId_key" ON "supplier_catalogs"("ocrRequestId");
CREATE INDEX "supplier_catalogs_organizationId_status_idx" ON "supplier_catalogs"("organizationId", "status");
CREATE INDEX "supplier_catalogs_organizationId_createdAt_idx" ON "supplier_catalogs"("organizationId", "createdAt");
CREATE INDEX "supplier_catalogs_status_idx" ON "supplier_catalogs"("status");
CREATE INDEX "supplier_catalogs_deletedAt_idx" ON "supplier_catalogs"("deletedAt");

-- AddForeignKey
ALTER TABLE "supplier_catalogs" ADD CONSTRAINT "supplier_catalogs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier_catalogs" ADD CONSTRAINT "supplier_catalogs_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "supplier_catalogs" ADD CONSTRAINT "supplier_catalogs_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable add catalogId to supplier_products
ALTER TABLE "supplier_products" ADD COLUMN "catalogId" TEXT;
CREATE INDEX "supplier_products_catalogId_idx" ON "supplier_products"("catalogId");
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_catalogId_fkey" FOREIGN KEY ("catalogId") REFERENCES "supplier_catalogs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
