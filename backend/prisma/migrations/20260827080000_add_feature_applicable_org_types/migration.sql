-- Add applicableOrgTypes to features table.
-- This moves org-type filtering from a hardcoded frontend constant into
-- backend-owned data, so new features only need to be updated in the seed.

ALTER TABLE "features" ADD COLUMN "applicableOrgTypes" "OrganizationType"[] NOT NULL DEFAULT '{}';

-- Backfill existing rows based on the seed registry:
UPDATE "features" SET "applicableOrgTypes" = ARRAY['PHARMACY'::"OrganizationType"]
  WHERE "key" IN ('rfq', 'quotation_comparison', 'supplier_management', 'purchase_orders', 'urgent_order');

UPDATE "features" SET "applicableOrgTypes" = ARRAY['SUPPLIER'::"OrganizationType"]
  WHERE "key" IN ('catalog_import', 'urgent_order_quotation');

UPDATE "features" SET "applicableOrgTypes" = ARRAY['PHARMACY'::"OrganizationType", 'SUPPLIER'::"OrganizationType"]
  WHERE "key" = 'quotation';
