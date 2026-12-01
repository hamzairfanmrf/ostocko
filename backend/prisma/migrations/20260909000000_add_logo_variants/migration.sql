-- AlterTable: add light/dark full logo + icon variants (all nullable, fallback to legacy logoUrl)
ALTER TABLE "platform_settings" ADD COLUMN "logoLightUrl" TEXT;
ALTER TABLE "platform_settings" ADD COLUMN "logoDarkUrl" TEXT;
ALTER TABLE "platform_settings" ADD COLUMN "logoIconUrl" TEXT;
ALTER TABLE "platform_settings" ADD COLUMN "logoIconDarkUrl" TEXT;

-- Backfill new columns from legacy logoUrl where present so existing branding keeps working
UPDATE "platform_settings" SET "logoLightUrl" = "logoUrl" WHERE "logoUrl" IS NOT NULL AND "logoLightUrl" IS NULL;
UPDATE "platform_settings" SET "logoDarkUrl" = "logoUrl" WHERE "logoUrl" IS NOT NULL AND "logoDarkUrl" IS NULL;
