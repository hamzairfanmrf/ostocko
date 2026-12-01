-- CreateEnum
CREATE TYPE "SubscriptionScheduledChangeType" AS ENUM ('UPGRADE', 'DOWNGRADE', 'CANCEL', 'PAUSE', 'RESUME');

-- CreateEnum
CREATE TYPE "SubscriptionScheduledChangeStatus" AS ENUM ('PENDING', 'APPLIED', 'CANCELED', 'FAILED');

-- CreateEnum
CREATE TYPE "SubscriptionHistoryEventType" AS ENUM ('SUBSCRIBED', 'TRIAL_STARTED', 'TRIAL_ENDED', 'PLAN_CHANGED', 'RENEWED', 'CANCELED', 'PAUSED', 'RESUMED', 'PAST_DUE', 'RECOVERED', 'EXPIRED');

-- CreateTable
CREATE TABLE "subscription_scheduled_changes" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "changeType" "SubscriptionScheduledChangeType" NOT NULL,
    "status" "SubscriptionScheduledChangeStatus" NOT NULL DEFAULT 'PENDING',
    "targetPlanId" TEXT,
    "targetPlanPriceId" TEXT,
    "providerChangeId" TEXT,
    "effectiveAt" TIMESTAMP(3),
    "providerStatus" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_scheduled_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subscription_history" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "eventType" "SubscriptionHistoryEventType" NOT NULL,
    "fromStatus" "SubscriptionStatus",
    "toStatus" "SubscriptionStatus" NOT NULL,
    "fromPlanId" TEXT,
    "toPlanId" TEXT,
    "fromPlanPriceId" TEXT,
    "toPlanPriceId" TEXT,
    "providerEventId" TEXT,
    "amount" INTEGER,
    "currency" TEXT,
    "metadata" JSONB,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "subscription_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "subscription_scheduled_changes_subscriptionId_status_idx" ON "subscription_scheduled_changes"("subscriptionId", "status");

-- CreateIndex
CREATE INDEX "subscription_history_subscriptionId_occurredAt_idx" ON "subscription_history"("subscriptionId", "occurredAt");

-- AddForeignKey
ALTER TABLE "subscription_scheduled_changes" ADD CONSTRAINT "subscription_scheduled_changes_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "organization_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_scheduled_changes" ADD CONSTRAINT "subscription_scheduled_changes_targetPlanId_fkey" FOREIGN KEY ("targetPlanId") REFERENCES "plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_scheduled_changes" ADD CONSTRAINT "subscription_scheduled_changes_targetPlanPriceId_fkey" FOREIGN KEY ("targetPlanPriceId") REFERENCES "plan_prices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "subscription_history" ADD CONSTRAINT "subscription_history_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "organization_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
