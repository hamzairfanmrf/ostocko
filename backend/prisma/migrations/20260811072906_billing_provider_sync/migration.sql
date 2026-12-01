/*
  Warnings:

  - You are about to drop the column `providerProductId` on the `plan_prices` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "ProviderSyncStatus" AS ENUM ('NOT_SYNCED', 'SYNCING', 'SYNCED', 'FAILED');

-- CreateEnum
CREATE TYPE "BillingProviderEventStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'IGNORED');

-- DropIndex
DROP INDEX "plan_prices_providerId_providerProductId_key";

-- AlterTable
ALTER TABLE "plan_prices" DROP COLUMN "providerProductId",
ADD COLUMN     "lastSyncError" TEXT,
ADD COLUMN     "lastSyncedAt" TIMESTAMP(3),
ADD COLUMN     "syncStatus" "ProviderSyncStatus" NOT NULL DEFAULT 'NOT_SYNCED';

-- CreateTable
CREATE TABLE "plan_providers" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "providerProductId" TEXT,
    "syncStatus" "ProviderSyncStatus" NOT NULL DEFAULT 'NOT_SYNCED',
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plan_providers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_price_history" (
    "id" TEXT NOT NULL,
    "planPriceId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "providerPriceId" TEXT,
    "currency" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "billingInterval" "BillingInterval" NOT NULL,
    "billingIntervalCount" INTEGER NOT NULL DEFAULT 1,
    "reason" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_price_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_provider_events" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "BillingProviderEventStatus" NOT NULL DEFAULT 'RECEIVED',
    "error" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "billing_provider_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plan_providers_providerId_syncStatus_idx" ON "plan_providers"("providerId", "syncStatus");

-- CreateIndex
CREATE UNIQUE INDEX "plan_providers_planId_providerId_key" ON "plan_providers"("planId", "providerId");

-- CreateIndex
CREATE UNIQUE INDEX "plan_providers_providerId_providerProductId_key" ON "plan_providers"("providerId", "providerProductId");

-- CreateIndex
CREATE INDEX "plan_price_history_planPriceId_idx" ON "plan_price_history"("planPriceId");

-- CreateIndex
CREATE INDEX "billing_provider_events_status_idx" ON "billing_provider_events"("status");

-- CreateIndex
CREATE INDEX "billing_provider_events_providerId_status_idx" ON "billing_provider_events"("providerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "billing_provider_events_providerId_providerEventId_key" ON "billing_provider_events"("providerId", "providerEventId");

-- AddForeignKey
ALTER TABLE "plan_providers" ADD CONSTRAINT "plan_providers_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_providers" ADD CONSTRAINT "plan_providers_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "billing_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_price_history" ADD CONSTRAINT "plan_price_history_planPriceId_fkey" FOREIGN KEY ("planPriceId") REFERENCES "plan_prices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_price_history" ADD CONSTRAINT "plan_price_history_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "billing_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_provider_events" ADD CONSTRAINT "billing_provider_events_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "billing_providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
