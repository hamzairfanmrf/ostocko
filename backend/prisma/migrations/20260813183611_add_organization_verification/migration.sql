-- CreateEnum
CREATE TYPE "OrganizationVerificationStatus" AS ENUM ('PENDING_VERIFICATION', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'VERIFIED', 'BLOCKED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "OrganizationVerificationActivationPolicy" AS ENUM ('IMMEDIATE', 'GRACE_PERIOD');

-- CreateEnum
CREATE TYPE "VerificationDocumentType" AS ENUM ('REGISTRE_DE_COMMERCE', 'NIF', 'NIS');

-- CreateEnum
CREATE TYPE "VerificationDocumentRequirement" AS ENUM ('REQUIRED', 'OPTIONAL');

-- CreateEnum
CREATE TYPE "VerificationDocumentReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'BLOCK';
ALTER TYPE "AuditAction" ADD VALUE 'REJECT';
ALTER TYPE "AuditAction" ADD VALUE 'REQUEST_CHANGES';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'VERIFICATION_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE 'VERIFICATION_ACTION_REQUIRED';
ALTER TYPE "NotificationType" ADD VALUE 'ORGANIZATION_VERIFIED';
ALTER TYPE "NotificationType" ADD VALUE 'ORGANIZATION_BLOCKED';
ALTER TYPE "NotificationType" ADD VALUE 'ORGANIZATION_SUSPENDED';
ALTER TYPE "NotificationType" ADD VALUE 'VERIFICATION_DEADLINE_APPROACHING';
ALTER TYPE "NotificationType" ADD VALUE 'VERIFICATION_DEADLINE_EXPIRED';

-- AlterTable
ALTER TABLE "platform_settings" ADD COLUMN     "organizationVerificationActivationPolicy" "OrganizationVerificationActivationPolicy" NOT NULL DEFAULT 'IMMEDIATE',
ADD COLUMN     "organizationVerificationEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "organizationVerificationGracePeriodDays" INTEGER DEFAULT 30;

-- CreateTable
CREATE TABLE "organization_verifications" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "status" "OrganizationVerificationStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "verificationDeadline" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "blockedAt" TIMESTAMP(3),
    "suspendedAt" TIMESTAMP(3),
    "actionRequiredReason" TEXT,
    "blockedReason" TEXT,
    "suspendedReason" TEXT,
    "reviewedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_verification_documents" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "verificationId" TEXT NOT NULL,
    "documentType" "VerificationDocumentType" NOT NULL,
    "fileName" TEXT,
    "fileKey" TEXT,
    "fileSize" INTEGER,
    "mimeType" TEXT,
    "reviewStatus" "VerificationDocumentReviewStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "uploadedAt" TIMESTAMP(3),
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_verification_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_verification_document_requirements" (
    "id" TEXT NOT NULL,
    "documentType" "VerificationDocumentType" NOT NULL,
    "requirement" "VerificationDocumentRequirement" NOT NULL DEFAULT 'REQUIRED',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_verification_document_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organization_verifications_organizationId_key" ON "organization_verifications"("organizationId");

-- CreateIndex
CREATE INDEX "organization_verifications_status_idx" ON "organization_verifications"("status");

-- CreateIndex
CREATE INDEX "organization_verifications_verificationDeadline_idx" ON "organization_verifications"("verificationDeadline");

-- CreateIndex
CREATE INDEX "organization_verification_documents_verificationId_idx" ON "organization_verification_documents"("verificationId");

-- CreateIndex
CREATE INDEX "organization_verification_documents_reviewStatus_idx" ON "organization_verification_documents"("reviewStatus");

-- CreateIndex
CREATE UNIQUE INDEX "organization_verification_documents_organizationId_document_key" ON "organization_verification_documents"("organizationId", "documentType");

-- CreateIndex
CREATE UNIQUE INDEX "organization_verification_document_requirements_documentTyp_key" ON "organization_verification_document_requirements"("documentType");

-- AddForeignKey
ALTER TABLE "organization_verifications" ADD CONSTRAINT "organization_verifications_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_verification_documents" ADD CONSTRAINT "organization_verification_documents_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_verification_documents" ADD CONSTRAINT "organization_verification_documents_verificationId_fkey" FOREIGN KEY ("verificationId") REFERENCES "organization_verifications"("id") ON DELETE CASCADE ON UPDATE CASCADE;
