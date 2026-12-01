-- AlterTable
CREATE TYPE "DiscoveryScope" AS ENUM ('CITY', 'STATE', 'COUNTRY', 'ANYWHERE');
ALTER TABLE "organizations" ADD COLUMN     "discoveryScope" "DiscoveryScope" NOT NULL DEFAULT 'CITY';