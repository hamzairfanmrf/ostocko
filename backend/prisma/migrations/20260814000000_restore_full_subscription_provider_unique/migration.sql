-- Revert the (providerId, providerSubscriptionId) guard to a FULL unique index.
--
-- Prisma's `upsert` / `createMany(skipDuplicates)` compile to an
-- `ON CONFLICT ("providerId","providerSubscriptionId")` clause, which Postgres
-- only accepts against a plain unique constraint — a partial unique index on
-- the same columns raises error 42P10 (no unique constraint matching the
-- ON CONFLICT specification). This broke the webhook processor's
-- organizationSubscription.upsert.
--
-- A full unique index is still safe for MANUAL rows: Postgres treats NULLs as
-- distinct in a unique index, so any number of rows where both columns are
-- NULL (manual subscriptions) can coexist. The schema already declares
-- `@@unique([providerId, providerSubscriptionId])`, so this also removes the
-- schema/DB drift.

DROP INDEX "organization_subscriptions_providerId_providerSubscriptionI_key";
CREATE UNIQUE INDEX "organization_subscriptions_providerId_providerSubscriptionI_key" ON "organization_subscriptions"("providerId", "providerSubscriptionId");