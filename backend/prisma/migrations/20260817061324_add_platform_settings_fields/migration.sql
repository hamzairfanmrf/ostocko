-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN     "faviconUrl" TEXT,
ADD COLUMN     "mailFromAddress" TEXT,
ADD COLUMN     "mailFromName" TEXT,
ADD COLUMN     "ogImageUrl" TEXT,
ADD COLUMN     "seoDescription" TEXT,
ADD COLUMN     "seoTitle" TEXT,
ADD COLUMN     "supportPhone" TEXT;
