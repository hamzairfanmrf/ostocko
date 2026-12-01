-- Remove BLOCKED from OrganizationVerificationStatus.
-- Existing BLOCKED rows are re-mapped to SUSPENDED (blockedReason carries over
-- into suspendedReason) so no denial-of-access data is lost.

ALTER TYPE "OrganizationVerificationStatus" RENAME TO "OrganizationVerificationStatus_old";

CREATE TYPE "OrganizationVerificationStatus" AS ENUM ('PENDING_VERIFICATION', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'VERIFIED', 'SUSPENDED');

ALTER TABLE "organization_verifications" ALTER COLUMN "status" DROP DEFAULT;

ALTER TABLE "organization_verifications"
  ALTER COLUMN "status" TYPE "OrganizationVerificationStatus"
  USING (
    CASE
      WHEN "status"::text = 'BLOCKED' THEN 'SUSPENDED'::"OrganizationVerificationStatus"
      ELSE ("status"::text)::"OrganizationVerificationStatus"
    END
  );

ALTER TABLE "organization_verifications"
  ALTER COLUMN "status" SET DEFAULT 'PENDING_VERIFICATION';

DROP TYPE "OrganizationVerificationStatus_old";

-- Carry the reason of converted BLOCKED rows into suspendedReason before the
-- blocked columns are dropped.
UPDATE "organization_verifications"
SET "suspendedReason" = COALESCE("suspendedReason", "blockedReason")
WHERE "suspendedReason" IS NULL AND "blockedReason" IS NOT NULL;

-- Blocked state/timestamps no longer exist — the single denial state is
-- SUSPENDED.
ALTER TABLE "organization_verifications" DROP COLUMN "blockedAt";
ALTER TABLE "organization_verifications" DROP COLUMN "blockedReason";
