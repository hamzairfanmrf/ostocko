-- Enable pg_trgm for trigram similarity search (supplier_products + catalog_products)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN trigram indexes for fast ILIKE / similarity search
CREATE INDEX IF NOT EXISTS supplier_products_product_trgm_idx
  ON "supplier_products" USING GIN ("productName" gin_trgm_ops, "manufacturer" gin_trgm_ops);

CREATE INDEX IF NOT EXISTS catalog_products_product_trgm_idx
  ON "catalog_products" USING GIN ("productName" gin_trgm_ops, "manufacturer" gin_trgm_ops);

-- Supplier-scoped index for active products (pharmacy-facing search)
CREATE INDEX IF NOT EXISTS supplier_products_active_org_idx
  ON "supplier_products" ("organizationId") WHERE "deletedAt" IS NULL AND "isActive" = true;

CREATE INDEX IF NOT EXISTS catalog_products_active_idx
  ON "catalog_products" ("catalogId") WHERE "deletedAt" IS NULL;
