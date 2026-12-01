-- CreateEnum
CREATE TYPE "CheckoutIntentStatus" AS ENUM ('PENDING', 'COMPLETED', 'EXPIRED');

-- CreateTable
CREATE TABLE "organization_checkout_intents" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "planPriceId" TEXT NOT NULL,
    "checkoutId" TEXT,
    "status" "CheckoutIntentStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_checkout_intents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "organization_checkout_intents_organizationId_status_idx" ON "organization_checkout_intents"("organizationId", "status");

-- CreateIndex
CREATE INDEX "organization_checkout_intents_status_idx" ON "organization_checkout_intents"("status");

-- Only one checkout in flight per organization at a time.
CREATE UNIQUE INDEX "organization_checkout_intents_active_org_uidx" ON "organization_checkout_intents"("organizationId") WHERE "status" = 'PENDING';

-- AddForeignKey
ALTER TABLE "organization_checkout_intents" ADD CONSTRAINT "organization_checkout_intents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_checkout_intents" ADD CONSTRAINT "organization_checkout_intents_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "billing_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_checkout_intents" ADD CONSTRAINT "organization_checkout_intents_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_checkout_intents" ADD CONSTRAINT "organization_checkout_intents_planPriceId_fkey" FOREIGN KEY ("planPriceId") REFERENCES "plan_prices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Demote duplicate active subscriptions that predate the unique guard (from
-- the old checkout race): keep only the newest active row per organization.
WITH ranked AS (
    SELECT
        "id",
        ROW_NUMBER() OVER (
            PARTITION BY "organizationId"
            ORDER BY "createdAt" DESC, "id" DESC
        ) AS rn
    FROM "organization_subscriptions"
    WHERE "status" IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'PAUSED')
)
UPDATE "organization_subscriptions"
SET "status" = 'CANCELED'
WHERE "id" IN (SELECT "id" FROM ranked WHERE rn > 1);

-- Enforce one active subscription per organization at the database level.
CREATE UNIQUE INDEX "organization_subscriptions_active_org_uidx" ON "organization_subscriptions"("organizationId") WHERE "status" IN ('TRIALING', 'ACTIVE', 'PAST_DUE', 'PAUSED');
