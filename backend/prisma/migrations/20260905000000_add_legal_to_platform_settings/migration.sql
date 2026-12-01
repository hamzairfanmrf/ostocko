-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN "privacyPolicy" TEXT;
ALTER TABLE "platform_settings" ADD COLUMN "termsOfService" TEXT;
ALTER TABLE "platform_settings" ADD COLUMN "privacyPolicyUpdatedAt" TIMESTAMP(3);
ALTER TABLE "platform_settings" ADD COLUMN "termsOfServiceUpdatedAt" TIMESTAMP(3);
