-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN "mailReplyToAddress" TEXT;
ALTER TABLE "platform_settings" ADD COLUMN "mailReplyToName" TEXT;
ALTER TABLE "platform_settings" ADD COLUMN "mailHeaders" JSONB DEFAULT '{}'::jsonb;
