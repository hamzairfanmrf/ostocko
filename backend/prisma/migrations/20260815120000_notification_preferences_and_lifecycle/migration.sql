-- Extend NotificationType with the account/signup and subscription lifecycle
-- events (ACCOUNT_CREATED, EMAIL_VERIFIED, SUBSCRIPTION_*) and drop the
-- obsolete ORGANIZATION_BLOCKED value. Any existing ORGANIZATION_BLOCKED rows
-- are re-mapped to ORGANIZATION_SUSPENDED (the single denial-of-access state),
-- mirroring how the verification status BLOCKED was folded into SUSPENDED.

ALTER TYPE "NotificationType" RENAME TO "NotificationType_old";

CREATE TYPE "NotificationType" AS ENUM (
  'ACCOUNT_CREATED',
  'EMAIL_VERIFIED',
  'USER_INVITED',
  'ORG_APPROVED',
  'ORG_SUSPENDED',
  'REQUEST_SENT',
  'QUOTATION_RECEIVED',
  'QUOTATION_UPDATED',
  'REQUEST_FINALIZED',
  'SUPPLIER_DECLINED',
  'SUPPLIER_AWARDED',
  'PROCUREMENT_CLOSED',
  'RFQ_EXPIRING',
  'CATALOG_PROCESSED',
  'CATALOG_FAILED',
  'CATALOG_CONFIRMED',
  'VERIFICATION_SUBMITTED',
  'VERIFICATION_ACTION_REQUIRED',
  'ORGANIZATION_VERIFIED',
  'ORGANIZATION_SUSPENDED',
  'VERIFICATION_DEADLINE_APPROACHING',
  'VERIFICATION_DEADLINE_EXPIRED',
  'SUBSCRIPTION_ACTIVATED',
  'SUBSCRIPTION_RENEWED',
  'SUBSCRIPTION_PLAN_CHANGED',
  'SUBSCRIPTION_PAUSED',
  'SUBSCRIPTION_RESUMED',
  'SUBSCRIPTION_CANCELED',
  'SUBSCRIPTION_EXPIRING',
  'SUBSCRIPTION_EXPIRED',
  'SUBSCRIPTION_PAST_DUE',
  'SUBSCRIPTION_RECOVERED',
  'SUBSCRIPTION_TRIAL_ENDED'
);

ALTER TABLE "notifications"
  ALTER COLUMN "type" TYPE "NotificationType"
  USING (
    CASE
      WHEN "type"::text = 'ORGANIZATION_BLOCKED' THEN 'ORGANIZATION_SUSPENDED'::"NotificationType"
      ELSE ("type"::text)::"NotificationType"
    END
  );

DROP TYPE "NotificationType_old";

-- Per-user email opt-out for a notification type. Absence of a row means the
-- default (emails enabled); the dispatcher routes disabled types to IN_APP.

CREATE TABLE "user_email_preferences" (
  "id"        TEXT           NOT NULL,
  "userId"    TEXT           NOT NULL,
  "type"      "NotificationType" NOT NULL,
  "enabled"   BOOLEAN        NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3)   NOT NULL,

  CONSTRAINT "user_email_preferences_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "user_email_preferences_userId_type_key"
  ON "user_email_preferences"("userId", "type");
CREATE INDEX "user_email_preferences_userId_idx"
  ON "user_email_preferences"("userId");

ALTER TABLE "user_email_preferences"
  ADD CONSTRAINT "user_email_preferences_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
