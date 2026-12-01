-- DropForeignKey
ALTER TABLE "organization_checkout_intents" DROP CONSTRAINT "organization_checkout_intents_planId_fkey";

-- DropForeignKey
ALTER TABLE "organization_checkout_intents" DROP CONSTRAINT "organization_checkout_intents_planPriceId_fkey";

-- DropForeignKey
ALTER TABLE "organization_checkout_intents" DROP CONSTRAINT "organization_checkout_intents_providerId_fkey";

-- AddForeignKey
ALTER TABLE "organization_checkout_intents" ADD CONSTRAINT "organization_checkout_intents_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "billing_providers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_checkout_intents" ADD CONSTRAINT "organization_checkout_intents_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
