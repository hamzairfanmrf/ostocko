/*
  Warnings:

  - The `status` column on the `supplier_catalogs` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - Changed the type of `sourceType` on the `supplier_catalogs` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- AlterTable
ALTER TABLE "supplier_catalogs" DROP COLUMN "sourceType",
ADD COLUMN     "sourceType" "CatalogSourceType" NOT NULL,
DROP COLUMN "status",
ADD COLUMN     "status" "CatalogStatus" NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE INDEX "supplier_catalogs_organizationId_status_idx" ON "supplier_catalogs"("organizationId", "status");

-- CreateIndex
CREATE INDEX "supplier_catalogs_status_idx" ON "supplier_catalogs"("status");
