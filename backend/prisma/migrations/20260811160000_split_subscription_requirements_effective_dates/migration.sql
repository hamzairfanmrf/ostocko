-- AlterTable
ALTER TABLE "platform_settings" DROP COLUMN "subscriptionRequirementMode",
DROP COLUMN "subscriptionRequirementEffectiveAt",
ADD COLUMN "subscriptionRequirementEffectiveAtPharmacy" TIMESTAMP(3),
ADD COLUMN "subscriptionRequirementEffectiveAtSupplier" TIMESTAMP(3);