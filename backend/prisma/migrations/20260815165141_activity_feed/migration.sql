-- CreateEnum
CREATE TYPE "ActivityCategory" AS ENUM ('RFQ', 'QUOTATION', 'CATALOG', 'SUBSCRIPTION', 'VERIFICATION', 'ORGANIZATION', 'PROCUREMENT', 'SUPPLIER');

-- CreateEnum
CREATE TYPE "ActivityAction" AS ENUM ('CREATED', 'UPDATED', 'SENT', 'SUBMITTED', 'REVISED', 'RECEIVED', 'AWARDED', 'DECLINED', 'CLOSED', 'FINALIZED', 'IMPORTED', 'PROCESSED', 'CONFIRMED', 'FAILED', 'ACTIVATED', 'RENEWED', 'PLAN_CHANGED', 'PAUSED', 'RESUMED', 'CANCELED', 'EXPIRED', 'EXPIRING', 'PAST_DUE', 'RECOVERED', 'TRIAL_ENDED', 'APPROVED', 'SUSPENDED', 'VERIFIED', 'ACTION_REQUIRED', 'REQUEST_CHANGES', 'INVITED');

-- CreateTable
CREATE TABLE "activities" (
    "id" TEXT NOT NULL,
    "category" "ActivityCategory" NOT NULL,
    "action" "ActivityAction" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB,
    "entityType" TEXT,
    "entityId" TEXT,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "activities_organizationId_createdAt_idx" ON "activities"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "activities_category_createdAt_idx" ON "activities"("category", "createdAt");

-- CreateIndex
CREATE INDEX "activities_entityType_entityId_idx" ON "activities"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: derive a curated activity feed from historical notifications.
-- Historical rows have no actor (the recipient is not the actor), so actorId
-- is NULL and actorName is 'System'. entityType/entityId are best-effort from
-- the notification `data` JSONB. Mirrors activity.constants.ts mapping.
INSERT INTO "activities" ("id", "category", "action", "title", "message", "data", "entityType", "entityId", "actorId", "actorName", "organizationId", "createdAt")
SELECT
    gen_random_uuid(),
    CASE "n"."type"
        WHEN 'ACCOUNT_CREATED' THEN 'ORGANIZATION'::"ActivityCategory"
        WHEN 'EMAIL_VERIFIED' THEN 'ORGANIZATION'::"ActivityCategory"
        WHEN 'USER_INVITED' THEN 'ORGANIZATION'::"ActivityCategory"
        WHEN 'ORG_APPROVED' THEN 'ORGANIZATION'::"ActivityCategory"
        WHEN 'ORG_SUSPENDED' THEN 'ORGANIZATION'::"ActivityCategory"
        WHEN 'REQUEST_SENT' THEN 'RFQ'::"ActivityCategory"
        WHEN 'QUOTATION_RECEIVED' THEN 'QUOTATION'::"ActivityCategory"
        WHEN 'QUOTATION_UPDATED' THEN 'QUOTATION'::"ActivityCategory"
        WHEN 'REQUEST_FINALIZED' THEN 'PROCUREMENT'::"ActivityCategory"
        WHEN 'SUPPLIER_DECLINED' THEN 'RFQ'::"ActivityCategory"
        WHEN 'SUPPLIER_AWARDED' THEN 'PROCUREMENT'::"ActivityCategory"
        WHEN 'PROCUREMENT_CLOSED' THEN 'PROCUREMENT'::"ActivityCategory"
        WHEN 'RFQ_EXPIRING' THEN 'RFQ'::"ActivityCategory"
        WHEN 'CATALOG_PROCESSED' THEN 'CATALOG'::"ActivityCategory"
        WHEN 'CATALOG_FAILED' THEN 'CATALOG'::"ActivityCategory"
        WHEN 'CATALOG_CONFIRMED' THEN 'CATALOG'::"ActivityCategory"
        WHEN 'VERIFICATION_SUBMITTED' THEN 'VERIFICATION'::"ActivityCategory"
        WHEN 'VERIFICATION_ACTION_REQUIRED' THEN 'VERIFICATION'::"ActivityCategory"
        WHEN 'ORGANIZATION_VERIFIED' THEN 'VERIFICATION'::"ActivityCategory"
        WHEN 'ORGANIZATION_SUSPENDED' THEN 'VERIFICATION'::"ActivityCategory"
        WHEN 'VERIFICATION_DEADLINE_APPROACHING' THEN 'VERIFICATION'::"ActivityCategory"
        WHEN 'VERIFICATION_DEADLINE_EXPIRED' THEN 'VERIFICATION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_ACTIVATED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_RENEWED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_PLAN_CHANGED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_PAUSED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_RESUMED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_CANCELED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_EXPIRING' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_EXPIRED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_PAST_DUE' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_RECOVERED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        WHEN 'SUBSCRIPTION_TRIAL_ENDED' THEN 'SUBSCRIPTION'::"ActivityCategory"
        ELSE 'ORGANIZATION'::"ActivityCategory"
    END,
    CASE "n"."type"
        WHEN 'ACCOUNT_CREATED' THEN 'CREATED'::"ActivityAction"
        WHEN 'EMAIL_VERIFIED' THEN 'VERIFIED'::"ActivityAction"
        WHEN 'USER_INVITED' THEN 'INVITED'::"ActivityAction"
        WHEN 'ORG_APPROVED' THEN 'APPROVED'::"ActivityAction"
        WHEN 'ORG_SUSPENDED' THEN 'SUSPENDED'::"ActivityAction"
        WHEN 'REQUEST_SENT' THEN 'SENT'::"ActivityAction"
        WHEN 'QUOTATION_RECEIVED' THEN 'RECEIVED'::"ActivityAction"
        WHEN 'QUOTATION_UPDATED' THEN 'REVISED'::"ActivityAction"
        WHEN 'REQUEST_FINALIZED' THEN 'FINALIZED'::"ActivityAction"
        WHEN 'SUPPLIER_DECLINED' THEN 'DECLINED'::"ActivityAction"
        WHEN 'SUPPLIER_AWARDED' THEN 'AWARDED'::"ActivityAction"
        WHEN 'PROCUREMENT_CLOSED' THEN 'CLOSED'::"ActivityAction"
        WHEN 'RFQ_EXPIRING' THEN 'EXPIRING'::"ActivityAction"
        WHEN 'CATALOG_PROCESSED' THEN 'PROCESSED'::"ActivityAction"
        WHEN 'CATALOG_FAILED' THEN 'FAILED'::"ActivityAction"
        WHEN 'CATALOG_CONFIRMED' THEN 'CONFIRMED'::"ActivityAction"
        WHEN 'VERIFICATION_SUBMITTED' THEN 'SUBMITTED'::"ActivityAction"
        WHEN 'VERIFICATION_ACTION_REQUIRED' THEN 'ACTION_REQUIRED'::"ActivityAction"
        WHEN 'ORGANIZATION_VERIFIED' THEN 'VERIFIED'::"ActivityAction"
        WHEN 'ORGANIZATION_SUSPENDED' THEN 'SUSPENDED'::"ActivityAction"
        WHEN 'VERIFICATION_DEADLINE_APPROACHING' THEN 'EXPIRING'::"ActivityAction"
        WHEN 'VERIFICATION_DEADLINE_EXPIRED' THEN 'EXPIRED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_ACTIVATED' THEN 'ACTIVATED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_RENEWED' THEN 'RENEWED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_PLAN_CHANGED' THEN 'PLAN_CHANGED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_PAUSED' THEN 'PAUSED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_RESUMED' THEN 'RESUMED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_CANCELED' THEN 'CANCELED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_EXPIRING' THEN 'EXPIRING'::"ActivityAction"
        WHEN 'SUBSCRIPTION_EXPIRED' THEN 'EXPIRED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_PAST_DUE' THEN 'PAST_DUE'::"ActivityAction"
        WHEN 'SUBSCRIPTION_RECOVERED' THEN 'RECOVERED'::"ActivityAction"
        WHEN 'SUBSCRIPTION_TRIAL_ENDED' THEN 'TRIAL_ENDED'::"ActivityAction"
        ELSE 'CREATED'::"ActivityAction"
    END,
    "n"."title",
    "n"."message",
    "n"."data",
    CASE "n"."type"
        WHEN 'ACCOUNT_CREATED' THEN 'organization'
        WHEN 'EMAIL_VERIFIED' THEN 'organization'
        WHEN 'USER_INVITED' THEN 'organization'
        WHEN 'ORG_APPROVED' THEN 'organization'
        WHEN 'ORG_SUSPENDED' THEN 'organization'
        WHEN 'REQUEST_SENT' THEN 'rfq'
        WHEN 'QUOTATION_RECEIVED' THEN 'quotation'
        WHEN 'QUOTATION_UPDATED' THEN 'quotation'
        WHEN 'REQUEST_FINALIZED' THEN 'procurement'
        WHEN 'SUPPLIER_DECLINED' THEN 'rfq'
        WHEN 'SUPPLIER_AWARDED' THEN 'procurement'
        WHEN 'PROCUREMENT_CLOSED' THEN 'procurement'
        WHEN 'RFQ_EXPIRING' THEN 'rfq'
        WHEN 'CATALOG_PROCESSED' THEN 'catalog'
        WHEN 'CATALOG_FAILED' THEN 'catalog'
        WHEN 'CATALOG_CONFIRMED' THEN 'catalog'
        WHEN 'VERIFICATION_SUBMITTED' THEN 'organization'
        WHEN 'VERIFICATION_ACTION_REQUIRED' THEN 'organization'
        WHEN 'ORGANIZATION_VERIFIED' THEN 'organization'
        WHEN 'ORGANIZATION_SUSPENDED' THEN 'organization'
        WHEN 'VERIFICATION_DEADLINE_APPROACHING' THEN 'organization'
        WHEN 'VERIFICATION_DEADLINE_EXPIRED' THEN 'organization'
        WHEN 'SUBSCRIPTION_ACTIVATED' THEN 'subscription'
        WHEN 'SUBSCRIPTION_RENEWED' THEN 'subscription'
        WHEN 'SUBSCRIPTION_PLAN_CHANGED' THEN 'subscription'
        WHEN 'SUBSCRIPTION_PAUSED' THEN 'subscription'
        WHEN 'SUBSCRIPTION_RESUMED' THEN 'subscription'
        WHEN 'SUBSCRIPTION_CANCELED' THEN 'subscription'
        WHEN 'SUBSCRIPTION_EXPIRING' THEN 'subscription'
        WHEN 'SUBSCRIPTION_EXPIRED' THEN 'subscription'
        WHEN 'SUBSCRIPTION_PAST_DUE' THEN 'subscription'
        WHEN 'SUBSCRIPTION_RECOVERED' THEN 'subscription'
        WHEN 'SUBSCRIPTION_TRIAL_ENDED' THEN 'subscription'
        ELSE 'organization'
    END,
    COALESCE("n"."data" ->> 'rfqId',
             "n"."data" ->> 'quotationId',
             "n"."data" ->> 'subscriptionId',
             "n"."data" ->> 'catalogId',
             "n"."data" ->> 'organizationId'),
    NULL,
    'System',
    "n"."organizationId",
    "n"."createdAt"
FROM "notifications" "n";

