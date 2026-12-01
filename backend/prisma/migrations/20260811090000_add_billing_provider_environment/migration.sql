-- AlterTable
-- Add environment discriminator column. Existing rows (single Paddle) become
-- the sandbox instance by default.
ALTER TABLE "billing_providers"
ADD COLUMN     "environment" TEXT NOT NULL DEFAULT 'sandbox';

-- DropIndex
-- providerKey is no longer unique on its own: (providerKey, environment) is.
DROP INDEX "billing_providers_providerKey_key";

-- CreateIndex
CREATE UNIQUE INDEX "billing_providers_providerKey_environment_key" ON "billing_providers"("providerKey", "environment");

-- CreateIndex
CREATE INDEX "billing_providers_environment_idx" ON "billing_providers"("environment");
