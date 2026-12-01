-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "contactUserId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "organizations_contactUserId_key" ON "organizations"("contactUserId");

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_contactUserId_fkey" FOREIGN KEY ("contactUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
