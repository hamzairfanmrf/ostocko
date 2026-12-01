-- AlterTable: add description and imageUrl to catalog_products for consistency with supplier_products
ALTER TABLE "catalog_products" ADD COLUMN "description" TEXT;
ALTER TABLE "catalog_products" ADD COLUMN "imageUrl" TEXT;
