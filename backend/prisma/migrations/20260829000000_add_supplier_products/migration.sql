-- CreateTable
CREATE TABLE "supplier_products" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "description" TEXT,
    "unitPrice" DECIMAL(10,2),
    "currency" TEXT,
    "discountPercent" DECIMAL(5,2),
    "quantity" INTEGER,
    "promoQuantity" INTEGER,
    "freeQuantity" INTEGER,
    "manufacturer" TEXT,
    "expiryDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "supplier_products_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "supplier_products_organizationId_productName_key" ON "supplier_products"("organizationId", "productName");
CREATE INDEX "supplier_products_organizationId_isActive_idx" ON "supplier_products"("organizationId", "isActive");
CREATE INDEX "supplier_products_organizationId_createdAt_idx" ON "supplier_products"("organizationId", "createdAt");
CREATE INDEX "supplier_products_deletedAt_idx" ON "supplier_products"("deletedAt");

-- AddForeignKey
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
