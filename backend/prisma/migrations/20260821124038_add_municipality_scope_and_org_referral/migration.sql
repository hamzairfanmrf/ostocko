-- AlterEnum
ALTER TYPE "DiscoveryScope" ADD VALUE 'MUNICIPALITY';

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "referredByOrgId" TEXT;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_referredByOrgId_fkey" FOREIGN KEY ("referredByOrgId") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
