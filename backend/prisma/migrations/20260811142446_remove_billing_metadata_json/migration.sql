/*
  Warnings:

  - You are about to drop the column `metadata` on the `billing_customers` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `features` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `organization_subscriptions` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `plan_features` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `plan_price_history` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `plan_prices` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `plan_trials` table. All the data in the column will be lost.
  - You are about to drop the column `metadata` on the `plans` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "billing_customers" DROP COLUMN "metadata";

-- AlterTable
ALTER TABLE "features" DROP COLUMN "metadata";

-- AlterTable
ALTER TABLE "organization_subscriptions" DROP COLUMN "metadata";

-- AlterTable
ALTER TABLE "plan_features" DROP COLUMN "metadata";

-- AlterTable
ALTER TABLE "plan_price_history" DROP COLUMN "metadata";

-- AlterTable
ALTER TABLE "plan_prices" DROP COLUMN "metadata";

-- AlterTable
ALTER TABLE "plan_trials" DROP COLUMN "metadata";

-- AlterTable
ALTER TABLE "plans" DROP COLUMN "metadata";
