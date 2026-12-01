-- DropIndex (idempotent - indexes may not exist on fresh DB, created later in 20260831000000)
DROP INDEX IF EXISTS "catalog_products_active_idx";
DROP INDEX IF EXISTS "catalog_products_product_trgm_idx";
DROP INDEX IF EXISTS "supplier_products_active_org_idx";
DROP INDEX IF EXISTS "supplier_products_product_trgm_idx";
