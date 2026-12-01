-- AlterTable
ALTER TABLE "comparison_snapshots" ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'USD';

-- AlterTable
ALTER TABLE "comparison_offers" ADD COLUMN     "currency" TEXT;