/*
  Warnings:

  - You are about to drop the column `defaultLimitType` on the `features` table. All the data in the column will be lost.
  - You are about to drop the column `enabled` on the `plan_features` table. All the data in the column will be lost.
  - You are about to drop the column `limitType` on the `plan_features` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "features" DROP COLUMN "defaultLimitType";

-- AlterTable
ALTER TABLE "plan_features" DROP COLUMN "enabled",
DROP COLUMN "limitType";

-- DropEnum
DROP TYPE "FeatureLimitType";
