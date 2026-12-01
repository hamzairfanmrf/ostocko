-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN     "requireSubscriptionPharmacy" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "requireSubscriptionSupplier" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "subscriptionRequirementMode" TEXT NOT NULL DEFAULT 'IMMEDIATE',
ADD COLUMN     "subscriptionRequirementEffectiveAt" TIMESTAMP(3);
