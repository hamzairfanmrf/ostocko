-- Admin subscription management (Phase 3.4)
-- 1. Manual subscriptions — rows granted by a platform admin with no provider
--    mapping (client's own org / partners never go through a checkout).
-- 2. Resettable usage baselines — admin "reset usage" records current live
--    counts so effective usage restarts from zero for COUNT-limit features.

-- CreateEnum
CREATE TYPE "SubscriptionSource" AS ENUM ('PROVIDER', 'MANUAL');

-- Add manual-subscription fields
ALTER TABLE "organization_subscriptions" ADD COLUMN "billingSource" "SubscriptionSource" NOT NULL DEFAULT 'PROVIDER';
ALTER TABLE "organization_subscriptions" ADD COLUMN "grantedById" TEXT;

ALTER TABLE "organization_subscriptions" ALTER COLUMN "billingCustomerId" DROP NOT NULL;
ALTER TABLE "organization_subscriptions" ALTER COLUMN "providerId" DROP NOT NULL;
ALTER TABLE "organization_subscriptions" ALTER COLUMN "providerSubscriptionId" DROP NOT NULL;

-- The unique provider mapping guard should only apply to provider-backed rows;
-- MANUAL rows (both null) may coexist in Postgres because NULLs are distinct.
DROP INDEX "organization_subscriptions_providerId_providerSubscriptionI_key";
CREATE UNIQUE INDEX "organization_subscriptions_providerId_providerSubscriptionI_key" ON "organization_subscriptions"("providerId", "providerSubscriptionId") WHERE "providerId" IS NOT NULL AND "providerSubscriptionId" IS NOT NULL;

-- CreateTable
CREATE TABLE "subscription_usage_resets" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "featureId" TEXT NOT NULL,
    "baselineCount" INTEGER NOT NULL,
    "reason" TEXT,
    "resetById" TEXT,
    "resetAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_usage_resets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "subscription_usage_resets_subscriptionId_featureId_idx" ON "subscription_usage_resets"("subscriptionId", "featureId");

-- AddForeignKey
ALTER TABLE "subscription_usage_resets" ADD CONSTRAINT "subscription_usage_resets_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "organization_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_usage_resets" ADD CONSTRAINT "subscription_usage_resets_featureId_fkey" FOREIGN KEY ("featureId") REFERENCES "features"("id") ON DELETE RESTRICT ON UPDATE CASCADE;