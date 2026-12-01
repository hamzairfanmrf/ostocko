-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'APPROVE', 'SUSPEND', 'FINALIZE', 'CANCEL');

-- CreateEnum
CREATE TYPE "AwardOutcomeStatus" AS ENUM ('PENDING_DELIVERY', 'PARTIALLY_DELIVERED', 'DELIVERED', 'CLOSED');

-- CreateEnum
CREATE TYPE "CatalogSourceType" AS ENUM ('FILE', 'TEXT');

-- CreateEnum
CREATE TYPE "CatalogStatus" AS ENUM ('PENDING', 'PROCESSING', 'OCR_PROCESSING', 'CLASSIFYING', 'REVIEW_REQUIRED', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ExternalSupplierStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('REQUEST_SENT', 'QUOTATION_RECEIVED', 'QUOTATION_UPDATED', 'REQUEST_FINALIZED', 'ORG_APPROVED', 'ORG_SUSPENDED', 'USER_INVITED', 'SUPPLIER_DECLINED', 'SUPPLIER_AWARDED', 'PROCUREMENT_CLOSED', 'RFQ_EXPIRING', 'CATALOG_PROCESSED', 'CATALOG_FAILED', 'CATALOG_CONFIRMED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'BOTH');

-- CreateEnum
CREATE TYPE "OrganizationType" AS ENUM ('PHARMACY', 'SUPPLIER', 'DISTRIBUTOR', 'BUYER');

-- CreateEnum
CREATE TYPE "OrganizationStatus" AS ENUM ('PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'INACTIVE');

-- CreateEnum
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('PENDING', 'PARTIAL', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "QuotationStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('PLATFORM', 'ORGANIZATION');

-- CreateEnum
CREATE TYPE "RoleScope" AS ENUM ('PLATFORM', 'ORGANIZATION');

-- CreateEnum
CREATE TYPE "RfqStatus" AS ENUM ('DRAFT', 'SENT', 'IN_REVIEW', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SupplierInvitationStatus" AS ENUM ('INVITED', 'VIEWED', 'STARTED', 'SUBMITTED', 'DECLINED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "ExternalSupplierInvitationStatus" AS ENUM ('INVITED', 'VIEWED', 'STARTED', 'SUBMITTED', 'DECLINED', 'EXPIRED');

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "changes" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "award_allocations" (
    "id" TEXT NOT NULL,
    "awardedQuantity" INTEGER NOT NULL,
    "awardedUnitPrice" DECIMAL(10,2) NOT NULL,
    "overAwardReason" TEXT,
    "outcomeStatus" "AwardOutcomeStatus" NOT NULL DEFAULT 'PENDING_DELIVERY',
    "expectedDeliveryDate" TIMESTAMP(3),
    "actualDeliveryDate" TIMESTAMP(3),
    "deliveredQuantity" INTEGER,
    "deliveredOnTime" BOOLEAN,
    "outcomeNotes" TEXT,
    "outcomeRecordedAt" TIMESTAMP(3),
    "organizationId" TEXT NOT NULL,
    "rfqId" TEXT NOT NULL,
    "rfqItemId" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "quotationItemId" TEXT NOT NULL,
    "supplierOrgId" TEXT,
    "externalSupplierId" TEXT,
    "awardedById" TEXT NOT NULL,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "award_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalogs" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sourceType" "CatalogSourceType" NOT NULL,
    "fileName" TEXT,
    "fileUrl" TEXT,
    "mimeType" TEXT,
    "rawText" TEXT,
    "contentHash" TEXT NOT NULL,
    "status" "CatalogStatus" NOT NULL DEFAULT 'PENDING',
    "ocrRequestId" TEXT,
    "ocrResultText" TEXT,
    "errorMessage" TEXT,
    "queuedAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "supplierName" TEXT,
    "supplierEmail" TEXT,
    "supplierPhone" TEXT,
    "confirmedById" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "pharmacyId" TEXT NOT NULL,
    "externalSupplierId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "catalogs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catalog_products" (
    "id" TEXT NOT NULL,
    "catalogId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "unitPrice" DECIMAL(10,2),
    "currency" TEXT,
    "discountPercent" DECIMAL(5,2),
    "quantity" INTEGER,
    "promoQuantity" INTEGER,
    "freeQuantity" INTEGER,
    "manufacturer" TEXT,
    "expiryDate" TIMESTAMP(3),
    "pageNumber" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "catalog_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comparison_snapshots" (
    "id" TEXT NOT NULL,
    "rfqId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "totalProducts" INTEGER NOT NULL DEFAULT 0,
    "totalSuppliers" INTEGER NOT NULL DEFAULT 0,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comparison_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comparison_products" (
    "id" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "rfqItemId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "awardedQuantity" INTEGER NOT NULL DEFAULT 0,
    "remainingQuantity" INTEGER NOT NULL DEFAULT 0,
    "specifications" TEXT,
    "recommendationSupplierId" TEXT,
    "recommendationBadge" TEXT,
    "recommendationReason" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comparison_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comparison_offers" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "supplierName" TEXT NOT NULL,
    "isExternal" BOOLEAN NOT NULL DEFAULT false,
    "quotationId" TEXT NOT NULL,
    "quotationItemId" TEXT NOT NULL,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "discountPercent" DECIMAL(5,2) NOT NULL,
    "promoQuantity" INTEGER,
    "freeUnits" INTEGER,
    "effectiveUnitCost" DECIMAL(10,4) NOT NULL,
    "effectiveTotal" DECIMAL(12,2) NOT NULL,
    "availableQuantity" INTEGER,
    "expiryDate" TIMESTAMP(3),
    "leadTimeDays" INTEGER,
    "moq" INTEGER,
    "scorePrice" DECIMAL(5,4) NOT NULL,
    "scoreAvailability" DECIMAL(5,4) NOT NULL,
    "scoreExpiry" DECIMAL(5,4) NOT NULL,
    "scoreDiscount" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "scoreFreeQty" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "scoreMoq" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comparison_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comparison_insights" (
    "id" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "supplierName" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comparison_insights_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_suppliers" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "city" TEXT,
    "country" TEXT,
    "taxId" TEXT,
    "website" TEXT,
    "contactPerson" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "status" "ExternalSupplierStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "pharmacyId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "external_suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'BOTH',
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "data" JSONB,
    "organizationId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "emailSent" BOOLEAN NOT NULL DEFAULT false,
    "emailSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "OrganizationType" NOT NULL,
    "status" "OrganizationStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "address" TEXT,
    "city" TEXT,
    "country" TEXT,
    "taxId" TEXT,
    "website" TEXT,
    "ownerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "suspendedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "userType" "UserType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "phone" TEXT,
    "organizationId" TEXT,
    "roleId" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_invites" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_invites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_orders" (
    "id" TEXT NOT NULL,
    "poNumber" TEXT NOT NULL,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'PENDING',
    "notes" TEXT,
    "organizationId" TEXT NOT NULL,
    "supplierOrgId" TEXT,
    "externalSupplierId" TEXT,
    "rfqId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_order_items" (
    "id" TEXT NOT NULL,
    "poId" TEXT NOT NULL,
    "rfqItemId" TEXT NOT NULL,
    "quotationItemId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "currency" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotations" (
    "id" TEXT NOT NULL,
    "status" "QuotationStatus" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 1,
    "notes" TEXT,
    "organizationId" TEXT,
    "externalSupplierId" TEXT,
    "rfqId" TEXT NOT NULL,
    "createdById" TEXT,
    "submittedByToken" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "rejectedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "deliveryDate" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,
    "isLatestVersion" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "quotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_items" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "rfqItemId" TEXT NOT NULL,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "currency" TEXT,
    "discountPercent" DECIMAL(5,2),
    "freeQuantity" INTEGER DEFAULT 0,
    "availableQuantity" INTEGER,
    "expiryDate" TIMESTAMP(3),
    "promoQuantity" INTEGER,
    "manufacturer" TEXT,
    "leadTimeDays" INTEGER,
    "moq" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "quotation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scope" "RoleScope" NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "rfqs" (
    "id" TEXT NOT NULL,
    "rfqNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "RfqStatus" NOT NULL DEFAULT 'DRAFT',
    "deadline" TIMESTAMP(3),
    "requiredDeliveryDate" TIMESTAMP(3),
    "organizationId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "finalizedById" TEXT,
    "finalizedAt" TIMESTAMP(3),
    "targetSuppliers" JSONB NOT NULL,
    "optimizationData" JSONB,
    "selectedScenario" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "rfqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_items" (
    "id" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "specifications" TEXT,
    "notes" TEXT,
    "productImageUrl" TEXT,
    "rfqId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedBy" TEXT,

    CONSTRAINT "rfq_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_invitations" (
    "id" TEXT NOT NULL,
    "status" "SupplierInvitationStatus" NOT NULL DEFAULT 'INVITED',
    "rfqId" TEXT NOT NULL,
    "supplierOrgId" TEXT NOT NULL,
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "declinedAt" TIMESTAMP(3),
    "expiredAt" TIMESTAMP(3),
    "lastInviteSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "external_supplier_invitations" (
    "id" TEXT NOT NULL,
    "status" "ExternalSupplierInvitationStatus" NOT NULL DEFAULT 'INVITED',
    "rfqId" TEXT NOT NULL,
    "externalSupplierId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "invitedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "viewedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "declinedAt" TIMESTAMP(3),
    "expiredAt" TIMESTAMP(3),
    "lastInviteSentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "external_supplier_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rfq_catalog_mapping_items" (
    "id" TEXT NOT NULL,
    "externalInvitationId" TEXT NOT NULL,
    "rfqItemId" TEXT NOT NULL,
    "catalogProductId" TEXT NOT NULL,
    "productName" TEXT NOT NULL,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "currency" TEXT,
    "discountPercent" DECIMAL(5,2),
    "quantity" INTEGER,
    "promoQuantity" INTEGER,
    "freeQuantity" INTEGER,
    "manufacturer" TEXT,
    "expiryDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rfq_catalog_mapping_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_settings" (
    "id" TEXT NOT NULL,
    "platformName" TEXT NOT NULL DEFAULT 'PharmaProc',
    "supportEmail" TEXT NOT NULL DEFAULT 'support@pharmaproc.com',
    "platformUrl" TEXT NOT NULL DEFAULT 'https://app.pharmaproc.com',
    "allowSelfRegistration" BOOLEAN NOT NULL DEFAULT true,
    "requireEmailVerification" BOOLEAN NOT NULL DEFAULT true,
    "enableAuditLogging" BOOLEAN NOT NULL DEFAULT true,
    "maintenanceMode" BOOLEAN NOT NULL DEFAULT false,
    "maintenanceMessage" TEXT,
    "maxUsersPerOrganization" INTEGER DEFAULT 100,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplier_stats" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "totalRequestsReceived" INTEGER NOT NULL DEFAULT 0,
    "totalQuotationsSubmitted" INTEGER NOT NULL DEFAULT 0,
    "responseRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "avgResponseTimeHours" DECIMAL(10,2),
    "avgPriceDeltaPercent" DECIMAL(5,2),
    "timesLowestPrice" INTEGER NOT NULL DEFAULT 0,
    "fulfillmentSuccessRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "partialFulfillmentCount" INTEGER NOT NULL DEFAULT 0,
    "overallScore" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "rank" INTEGER,
    "lastUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "supplier_stats_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "audit_logs_organizationId_createdAt_idx" ON "audit_logs"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_userId_createdAt_idx" ON "audit_logs"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_entity_entityId_idx" ON "audit_logs"("entity", "entityId");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "award_allocations_rfqId_idx" ON "award_allocations"("rfqId");

-- CreateIndex
CREATE INDEX "award_allocations_rfqItemId_idx" ON "award_allocations"("rfqItemId");

-- CreateIndex
CREATE INDEX "award_allocations_supplierOrgId_idx" ON "award_allocations"("supplierOrgId");

-- CreateIndex
CREATE INDEX "award_allocations_externalSupplierId_idx" ON "award_allocations"("externalSupplierId");

-- CreateIndex
CREATE INDEX "award_allocations_organizationId_idx" ON "award_allocations"("organizationId");

-- CreateIndex
CREATE INDEX "award_allocations_outcomeStatus_idx" ON "award_allocations"("outcomeStatus");

-- CreateIndex
CREATE INDEX "award_allocations_deletedAt_idx" ON "award_allocations"("deletedAt");

-- CreateIndex
CREATE INDEX "catalogs_pharmacyId_status_idx" ON "catalogs"("pharmacyId", "status");

-- CreateIndex
CREATE INDEX "catalogs_pharmacyId_createdAt_idx" ON "catalogs"("pharmacyId", "createdAt");

-- CreateIndex
CREATE INDEX "catalogs_externalSupplierId_idx" ON "catalogs"("externalSupplierId");

-- CreateIndex
CREATE INDEX "catalogs_status_idx" ON "catalogs"("status");

-- CreateIndex
CREATE INDEX "catalogs_deletedAt_idx" ON "catalogs"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "catalogs_ocrRequestId_key" ON "catalogs"("ocrRequestId");

-- CreateIndex
CREATE INDEX "catalog_products_catalogId_idx" ON "catalog_products"("catalogId");

-- CreateIndex
CREATE INDEX "catalog_products_deletedAt_idx" ON "catalog_products"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "catalog_products_catalogId_productName_key" ON "catalog_products"("catalogId", "productName");

-- CreateIndex
CREATE UNIQUE INDEX "comparison_snapshots_rfqId_key" ON "comparison_snapshots"("rfqId");

-- CreateIndex
CREATE INDEX "comparison_snapshots_rfqId_idx" ON "comparison_snapshots"("rfqId");

-- CreateIndex
CREATE INDEX "comparison_snapshots_organizationId_idx" ON "comparison_snapshots"("organizationId");

-- CreateIndex
CREATE INDEX "comparison_products_snapshotId_idx" ON "comparison_products"("snapshotId");

-- CreateIndex
CREATE INDEX "comparison_products_rfqItemId_idx" ON "comparison_products"("rfqItemId");

-- CreateIndex
CREATE INDEX "comparison_offers_productId_idx" ON "comparison_offers"("productId");

-- CreateIndex
CREATE INDEX "comparison_offers_supplierId_idx" ON "comparison_offers"("supplierId");

-- CreateIndex
CREATE INDEX "comparison_insights_snapshotId_idx" ON "comparison_insights"("snapshotId");

-- CreateIndex
CREATE INDEX "comparison_insights_type_idx" ON "comparison_insights"("type");

-- CreateIndex
CREATE INDEX "external_suppliers_pharmacyId_idx" ON "external_suppliers"("pharmacyId");

-- CreateIndex
CREATE INDEX "external_suppliers_pharmacyId_status_idx" ON "external_suppliers"("pharmacyId", "status");

-- CreateIndex
CREATE INDEX "external_suppliers_deletedAt_idx" ON "external_suppliers"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "external_suppliers_pharmacyId_name_email_key" ON "external_suppliers"("pharmacyId", "name", "email");

-- CreateIndex
CREATE INDEX "notifications_userId_isRead_idx" ON "notifications"("userId", "isRead");

-- CreateIndex
CREATE INDEX "notifications_organizationId_createdAt_idx" ON "notifications"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_type_idx" ON "notifications"("type");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_email_key" ON "organizations"("email");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_taxId_key" ON "organizations"("taxId");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_ownerId_key" ON "organizations"("ownerId");

-- CreateIndex
CREATE INDEX "organizations_type_status_idx" ON "organizations"("type", "status");

-- CreateIndex
CREATE INDEX "organizations_email_idx" ON "organizations"("email");

-- CreateIndex
CREATE INDEX "organizations_deletedAt_idx" ON "organizations"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_organizationId_idx" ON "users"("organizationId");

-- CreateIndex
CREATE INDEX "users_userType_idx" ON "users"("userType");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_deletedAt_idx" ON "users"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_tokenHash_key" ON "verification_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "verification_tokens_userId_idx" ON "verification_tokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_tokenHash_key" ON "password_reset_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_userId_idx" ON "password_reset_tokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_tokens_userId_idx" ON "refresh_tokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "user_invites_tokenHash_key" ON "user_invites"("tokenHash");

-- CreateIndex
CREATE INDEX "user_invites_tokenHash_idx" ON "user_invites"("tokenHash");

-- CreateIndex
CREATE INDEX "user_invites_email_organizationId_idx" ON "user_invites"("email", "organizationId");

-- CreateIndex
CREATE INDEX "user_invites_expiresAt_idx" ON "user_invites"("expiresAt");

-- CreateIndex
CREATE INDEX "purchase_orders_organizationId_status_idx" ON "purchase_orders"("organizationId", "status");

-- CreateIndex
CREATE INDEX "purchase_orders_rfqId_idx" ON "purchase_orders"("rfqId");

-- CreateIndex
CREATE INDEX "purchase_orders_supplierOrgId_idx" ON "purchase_orders"("supplierOrgId");

-- CreateIndex
CREATE INDEX "purchase_orders_externalSupplierId_idx" ON "purchase_orders"("externalSupplierId");

-- CreateIndex
CREATE INDEX "purchase_orders_deletedAt_idx" ON "purchase_orders"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_organizationId_poNumber_key" ON "purchase_orders"("organizationId", "poNumber");

-- CreateIndex
CREATE INDEX "purchase_order_items_poId_idx" ON "purchase_order_items"("poId");

-- CreateIndex
CREATE INDEX "purchase_order_items_rfqItemId_idx" ON "purchase_order_items"("rfqItemId");

-- CreateIndex
CREATE INDEX "quotations_organizationId_status_idx" ON "quotations"("organizationId", "status");

-- CreateIndex
CREATE INDEX "quotations_externalSupplierId_idx" ON "quotations"("externalSupplierId");

-- CreateIndex
CREATE INDEX "quotations_rfqId_status_idx" ON "quotations"("rfqId", "status");

-- CreateIndex
CREATE INDEX "quotations_rfqId_isLatestVersion_idx" ON "quotations"("rfqId", "isLatestVersion");

-- CreateIndex
CREATE INDEX "quotations_deletedAt_idx" ON "quotations"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "quotations_rfqId_organizationId_externalSupplierId_version_key" ON "quotations"("rfqId", "organizationId", "externalSupplierId", "version");

-- CreateIndex
CREATE INDEX "quotation_items_quotationId_idx" ON "quotation_items"("quotationId");

-- CreateIndex
CREATE INDEX "quotation_items_rfqItemId_idx" ON "quotation_items"("rfqItemId");

-- CreateIndex
CREATE INDEX "quotation_items_deletedAt_idx" ON "quotation_items"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "quotation_items_quotationId_rfqItemId_key" ON "quotation_items"("quotationId", "rfqItemId");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_roleId_permissionId_key" ON "role_permissions"("roleId", "permissionId");

-- CreateIndex
CREATE INDEX "rfqs_organizationId_status_idx" ON "rfqs"("organizationId", "status");

-- CreateIndex
CREATE INDEX "rfqs_createdById_idx" ON "rfqs"("createdById");

-- CreateIndex
CREATE INDEX "rfqs_status_deadline_idx" ON "rfqs"("status", "deadline");

-- CreateIndex
CREATE INDEX "rfqs_deletedAt_idx" ON "rfqs"("deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "rfqs_organizationId_rfqNumber_key" ON "rfqs"("organizationId", "rfqNumber");

-- CreateIndex
CREATE INDEX "rfq_items_rfqId_idx" ON "rfq_items"("rfqId");

-- CreateIndex
CREATE INDEX "rfq_items_deletedAt_idx" ON "rfq_items"("deletedAt");

-- CreateIndex
CREATE INDEX "supplier_invitations_supplierOrgId_status_idx" ON "supplier_invitations"("supplierOrgId", "status");

-- CreateIndex
CREATE INDEX "supplier_invitations_rfqId_idx" ON "supplier_invitations"("rfqId");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_invitations_rfqId_supplierOrgId_key" ON "supplier_invitations"("rfqId", "supplierOrgId");

-- CreateIndex
CREATE UNIQUE INDEX "external_supplier_invitations_token_key" ON "external_supplier_invitations"("token");

-- CreateIndex
CREATE INDEX "external_supplier_invitations_externalSupplierId_status_idx" ON "external_supplier_invitations"("externalSupplierId", "status");

-- CreateIndex
CREATE INDEX "external_supplier_invitations_rfqId_idx" ON "external_supplier_invitations"("rfqId");

-- CreateIndex
CREATE INDEX "external_supplier_invitations_token_idx" ON "external_supplier_invitations"("token");

-- CreateIndex
CREATE UNIQUE INDEX "external_supplier_invitations_rfqId_externalSupplierId_key" ON "external_supplier_invitations"("rfqId", "externalSupplierId");

-- CreateIndex
CREATE INDEX "rfq_catalog_mapping_items_externalInvitationId_idx" ON "rfq_catalog_mapping_items"("externalInvitationId");

-- CreateIndex
CREATE INDEX "rfq_catalog_mapping_items_rfqItemId_idx" ON "rfq_catalog_mapping_items"("rfqItemId");

-- CreateIndex
CREATE UNIQUE INDEX "rfq_catalog_mapping_items_externalInvitationId_rfqItemId_key" ON "rfq_catalog_mapping_items"("externalInvitationId", "rfqItemId");

-- CreateIndex
CREATE UNIQUE INDEX "supplier_stats_organizationId_key" ON "supplier_stats"("organizationId");

-- CreateIndex
CREATE INDEX "supplier_stats_overallScore_idx" ON "supplier_stats"("overallScore");

-- CreateIndex
CREATE INDEX "supplier_stats_rank_idx" ON "supplier_stats"("rank");

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "award_allocations" ADD CONSTRAINT "award_allocations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "award_allocations" ADD CONSTRAINT "award_allocations_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "award_allocations" ADD CONSTRAINT "award_allocations_rfqItemId_fkey" FOREIGN KEY ("rfqItemId") REFERENCES "rfq_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "award_allocations" ADD CONSTRAINT "award_allocations_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "award_allocations" ADD CONSTRAINT "award_allocations_quotationItemId_fkey" FOREIGN KEY ("quotationItemId") REFERENCES "quotation_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "award_allocations" ADD CONSTRAINT "award_allocations_supplierOrgId_fkey" FOREIGN KEY ("supplierOrgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "award_allocations" ADD CONSTRAINT "award_allocations_externalSupplierId_fkey" FOREIGN KEY ("externalSupplierId") REFERENCES "external_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "award_allocations" ADD CONSTRAINT "award_allocations_awardedById_fkey" FOREIGN KEY ("awardedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogs" ADD CONSTRAINT "catalogs_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogs" ADD CONSTRAINT "catalogs_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogs" ADD CONSTRAINT "catalogs_externalSupplierId_fkey" FOREIGN KEY ("externalSupplierId") REFERENCES "external_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalogs" ADD CONSTRAINT "catalogs_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "catalog_products" ADD CONSTRAINT "catalog_products_catalogId_fkey" FOREIGN KEY ("catalogId") REFERENCES "catalogs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_products" ADD CONSTRAINT "comparison_products_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "comparison_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_offers" ADD CONSTRAINT "comparison_offers_productId_fkey" FOREIGN KEY ("productId") REFERENCES "comparison_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comparison_insights" ADD CONSTRAINT "comparison_insights_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "comparison_snapshots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_suppliers" ADD CONSTRAINT "external_suppliers_pharmacyId_fkey" FOREIGN KEY ("pharmacyId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_tokens" ADD CONSTRAINT "verification_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invites" ADD CONSTRAINT "user_invites_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invites" ADD CONSTRAINT "user_invites_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_supplierOrgId_fkey" FOREIGN KEY ("supplierOrgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_externalSupplierId_fkey" FOREIGN KEY ("externalSupplierId") REFERENCES "external_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_poId_fkey" FOREIGN KEY ("poId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_rfqItemId_fkey" FOREIGN KEY ("rfqItemId") REFERENCES "rfq_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_order_items" ADD CONSTRAINT "purchase_order_items_quotationItemId_fkey" FOREIGN KEY ("quotationItemId") REFERENCES "quotation_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_externalSupplierId_fkey" FOREIGN KEY ("externalSupplierId") REFERENCES "external_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_rfqItemId_fkey" FOREIGN KEY ("rfqItemId") REFERENCES "rfq_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfqs" ADD CONSTRAINT "rfqs_finalizedById_fkey" FOREIGN KEY ("finalizedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_items" ADD CONSTRAINT "rfq_items_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invitations" ADD CONSTRAINT "supplier_invitations_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_invitations" ADD CONSTRAINT "supplier_invitations_supplierOrgId_fkey" FOREIGN KEY ("supplierOrgId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_supplier_invitations" ADD CONSTRAINT "external_supplier_invitations_rfqId_fkey" FOREIGN KEY ("rfqId") REFERENCES "rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "external_supplier_invitations" ADD CONSTRAINT "external_supplier_invitations_externalSupplierId_fkey" FOREIGN KEY ("externalSupplierId") REFERENCES "external_suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_catalog_mapping_items" ADD CONSTRAINT "rfq_catalog_mapping_items_externalInvitationId_fkey" FOREIGN KEY ("externalInvitationId") REFERENCES "external_supplier_invitations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_catalog_mapping_items" ADD CONSTRAINT "rfq_catalog_mapping_items_rfqItemId_fkey" FOREIGN KEY ("rfqItemId") REFERENCES "rfq_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rfq_catalog_mapping_items" ADD CONSTRAINT "rfq_catalog_mapping_items_catalogProductId_fkey" FOREIGN KEY ("catalogProductId") REFERENCES "catalog_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplier_stats" ADD CONSTRAINT "supplier_stats_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
