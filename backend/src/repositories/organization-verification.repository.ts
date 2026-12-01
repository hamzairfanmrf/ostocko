import { Injectable } from '@nestjs/common';
import {
  OrganizationVerificationStatus,
  Prisma,
  VerificationDocumentRequirement,
  VerificationDocumentReviewStatus,
  VerificationDocumentType,
} from '@db';
import { buildDateRangeFilter } from '@/common/helpers/pagination.helpers';
import { PrismaService } from '@/prisma/prisma.service';
import type { Tx } from './types';

// ---------------------------------------------------------------------------
// Reusable select / include shapes
// ---------------------------------------------------------------------------

const DOCUMENT_SELECT = {
  id: true,
  organizationId: true,
  verificationId: true,
  documentType: true,
  documentNumber: true,
  fileName: true,
  fileKey: true,
  fileSize: true,
  mimeType: true,
  reviewStatus: true,
  rejectionReason: true,
  uploadedAt: true,
  reviewedAt: true,
  reviewedBy: true,
  createdAt: true,
  updatedAt: true,
} as const;

const VERIFICATION_INCLUDE = {
  documents: { orderBy: { createdAt: 'asc' } },
} as const;

const REQUIREMENT_SELECT = {
  id: true,
  documentType: true,
  requirement: true,
  enabled: true,
  updatedBy: true,
  updatedAt: true,
} as const;

// ---------------------------------------------------------------------------
// Return type helpers
// ---------------------------------------------------------------------------

export type VerificationDocumentRow =
  Prisma.OrganizationVerificationDocumentGetPayload<{
    select: typeof DOCUMENT_SELECT;
  }>;

export type VerificationRow = Prisma.OrganizationVerificationGetPayload<{
  include: typeof VERIFICATION_INCLUDE;
}>;

export type RequirementRow =
  Prisma.OrganizationVerificationDocumentRequirementGetPayload<{
    select: typeof REQUIREMENT_SELECT;
  }>;

export type VerificationListItem = {
  id: string;
  name: string;
  email: string;
  type: string;
  status: string;
  owner: { email: string } | null;
  verification: {
    status: OrganizationVerificationStatus;
    verificationDeadline: Date | null;
    verifiedAt: Date | null;
    submittedAt: Date | null;
    suspendedAt: Date | null;
    actionRequiredReason: string | null;
  } | null;
};

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

@Injectable()
export class OrganizationVerificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- verification (1:1 with org) -----------------------------------

  /** Load the verification record for an org with its documents. */
  async findVerificationByOrgId(
    orgId: string,
  ): Promise<VerificationRow | null> {
    return (
      (await this.prisma.organizationVerification.findUnique({
        where: { organizationId: orgId },
        include: VERIFICATION_INCLUDE,
      })) ?? null
    );
  }

  /** Load the verification record for an org (status + deadline only). */
  async findVerificationStateByOrgId(orgId: string): Promise<{
    status: OrganizationVerificationStatus;
    verificationDeadline: Date | null;
  } | null> {
    return (
      (await this.prisma.organizationVerification.findUnique({
        where: { organizationId: orgId },
        select: { status: true, verificationDeadline: true },
      })) ?? null
    );
  }

  /**
   * Create a verification record if one does not exist yet. Returns the
   * existing record when present (idempotent).
   */
  async ensureVerification(
    orgId: string,
    data: {
      status?: OrganizationVerificationStatus;
      verificationDeadline?: Date | null;
    },
    tx?: Tx,
  ): Promise<VerificationRow> {
    const client = tx ?? this.prisma;
    const existing = await client.organizationVerification.findUnique({
      where: { organizationId: orgId },
      include: VERIFICATION_INCLUDE,
    });
    if (existing) return existing;

    return client.organizationVerification.create({
      data: {
        organizationId: orgId,
        status:
          data.status ?? OrganizationVerificationStatus.PENDING_VERIFICATION,
        verificationDeadline: data.verificationDeadline ?? null,
      },
      include: VERIFICATION_INCLUDE,
    });
  }

  /** Update fields on an org's verification record. */
  async updateVerification(
    orgId: string,
    data: {
      status?: OrganizationVerificationStatus;
      verificationDeadline?: Date | null;
      submittedAt?: Date | null;
      verifiedAt?: Date | null;
      suspendedAt?: Date | null;
      actionRequiredReason?: string | null;
      suspendedReason?: string | null;
      reviewedBy?: string;
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.organizationVerification.update({
      where: { organizationId: orgId },
      data,
      include: VERIFICATION_INCLUDE,
    });
  }

  // ---------- documents ------------------------------------------------------

  /** Find a single verification document scoped to an org. */
  async findDocumentInOrg(documentId: string, orgId: string) {
    return (
      (await this.prisma.organizationVerificationDocument.findFirst({
        where: { id: documentId, organizationId: orgId },
      })) ?? null
    );
  }

  /** Find a single verification document by id (admin, cross-org). */
  async findDocumentById(documentId: string) {
    return (
      (await this.prisma.organizationVerificationDocument.findUnique({
        where: { id: documentId },
      })) ?? null
    );
  }

  /**
   * Upsert the document for an (org, documentType). Accepts a document number
   * and/or an uploaded file — the number alone is enough to consider the
   * document provided. Re-uploading a file resets the review status to PENDING
   * so admin re-reviews the latest file.
   */
  async upsertDocument(
    orgId: string,
    data: {
      verificationId: string;
      documentType: VerificationDocumentType;
      documentNumber?: string | null;
      fileName?: string | null;
      fileKey?: string | null;
      fileSize?: number | null;
      mimeType?: string | null;
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    const existing = await client.organizationVerificationDocument.findUnique({
      where: {
        organizationId_documentType: {
          organizationId: orgId,
          documentType: data.documentType,
        },
      },
    });
    if (existing) {
      return client.organizationVerificationDocument.update({
        where: { id: existing.id },
        data: {
          ...(data.documentNumber !== undefined && {
            documentNumber: data.documentNumber ?? null,
          }),
          ...(data.fileKey !== undefined && {
            fileName: data.fileName ?? null,
            fileKey: data.fileKey ?? null,
            fileSize: data.fileSize ?? null,
            mimeType: data.mimeType ?? null,
          }),
          reviewStatus: VerificationDocumentReviewStatus.PENDING,
          rejectionReason: null,
          uploadedAt: data.fileKey ? new Date() : existing.uploadedAt,
          reviewedAt: null,
          reviewedBy: null,
        },
        select: DOCUMENT_SELECT,
      });
    }
    return client.organizationVerificationDocument.create({
      data: {
        organizationId: orgId,
        verificationId: data.verificationId,
        documentType: data.documentType,
        documentNumber: data.documentNumber ?? null,
        fileName: data.fileName ?? null,
        fileKey: data.fileKey ?? null,
        fileSize: data.fileSize ?? null,
        mimeType: data.mimeType ?? null,
        reviewStatus: VerificationDocumentReviewStatus.PENDING,
        uploadedAt: data.fileKey ? new Date() : null,
      },
      select: DOCUMENT_SELECT,
    });
  }

  /** Delete a document (soft removal — the file is kept for auditability). */
  async deleteDocument(documentId: string, orgId: string): Promise<void> {
    await this.prisma.organizationVerificationDocument.deleteMany({
      where: { id: documentId, organizationId: orgId },
    });
  }

  /** Admin review of a single document (approve / reject with reason). */
  async reviewDocument(
    documentId: string,
    data: {
      reviewStatus: VerificationDocumentReviewStatus;
      reviewedBy: string;
      rejectionReason?: string | null;
    },
  ) {
    return this.prisma.organizationVerificationDocument.update({
      where: { id: documentId },
      data: {
        reviewStatus: data.reviewStatus,
        reviewedBy: data.reviewedBy,
        rejectionReason: data.rejectionReason ?? null,
        reviewedAt: new Date(),
      },
      select: DOCUMENT_SELECT,
    });
  }

  // ---------- document requirements (global policy) --------------------------

  /** Load the configured requirements for all document types. */
  async findRequirements(): Promise<RequirementRow[]> {
    return this.prisma.organizationVerificationDocumentRequirement.findMany({
      orderBy: { documentType: 'asc' },
      select: REQUIREMENT_SELECT,
    });
  }

  /** Load the requirement for a single document type (or null). */
  async findRequirementByType(documentType: VerificationDocumentType) {
    return (
      (await this.prisma.organizationVerificationDocumentRequirement.findUnique(
        {
          where: { documentType },
          select: REQUIREMENT_SELECT,
        },
      )) ?? null
    );
  }

  /** Upsert a requirement row for a document type. */
  async upsertRequirement(
    documentType: VerificationDocumentType,
    data: {
      requirement?: VerificationDocumentRequirement;
      enabled?: boolean;
      updatedBy?: string | null;
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.organizationVerificationDocumentRequirement.upsert({
      where: { documentType },
      create: {
        documentType,
        requirement:
          data.requirement ?? VerificationDocumentRequirement.REQUIRED,
        enabled: data.enabled ?? true,
        updatedBy: data.updatedBy ?? null,
      },
      update: {
        ...(data.requirement !== undefined && {
          requirement: data.requirement,
        }),
        ...(data.enabled !== undefined && { enabled: data.enabled }),
        ...(data.updatedBy !== undefined && { updatedBy: data.updatedBy }),
      },
      select: REQUIREMENT_SELECT,
    });
  }

  // ---------- admin list + scheduler queries --------------------------------

  /**
   * Paginated list of organizations together with their verification state.
   * Filterable by verification status and searchable by org name/email.
   */
  async findVerificationPage(
    filters: {
      search?: string;
      status?: OrganizationVerificationStatus;
      dateFrom?: string;
      dateTo?: string;
      dateField?: string;
    },
    opts: {
      orderBy:
        | Prisma.OrganizationOrderByWithRelationInput
        | Prisma.OrganizationOrderByWithRelationInput[];
      skip: number;
      take: number;
    },
  ): Promise<[VerificationListItem[], number]> {
    const where: Prisma.OrganizationWhereInput = {
      deletedAt: null,
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        filters.dateField,
      ) ?? {}),
      ...(filters.status && { verification: { status: filters.status } }),
      ...(filters.search && {
        OR: [
          { name: { contains: filters.search, mode: 'insensitive' } },
          { email: { contains: filters.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        select: {
          id: true,
          name: true,
          email: true,
          type: true,
          status: true,
          owner: { select: { email: true } },
          verification: {
            select: {
              status: true,
              verificationDeadline: true,
              verifiedAt: true,
              submittedAt: true,
              suspendedAt: true,
              actionRequiredReason: true,
            },
          },
        },
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
      }),
      this.prisma.organization.count({ where }),
    ]);

    return [rows, total];
  }

  /**
   * Orgs still in the verification pipeline whose grace deadline falls within
   * `withinDays`. Used by the deadline-approaching scheduler.
   */
  async findUnverifiedWithDeadlineWithin(
    withinDays: number,
    now: Date,
  ): Promise<
    Array<{
      organizationId: string;
      verificationDeadline: Date | null;
      organization: { name: string };
    }>
  > {
    const horizon = new Date(now.getTime() + withinDays * 24 * 60 * 60 * 1000);
    return this.prisma.organizationVerification.findMany({
      where: {
        status: {
          in: [
            'PENDING_VERIFICATION',
            'UNDER_REVIEW',
            'ACTION_REQUIRED',
          ] as OrganizationVerificationStatus[],
        },
        verificationDeadline: { gte: now, lte: horizon },
      },
      select: {
        organizationId: true,
        verificationDeadline: true,
        organization: { select: { name: true } },
      },
    });
  }

  /**
   * Orgs still unverified whose grace deadline has passed. Used by the
   * deadline-expired scheduler (enforcement itself is deadline-computed).
   */
  async findUnverifiedWithExpiredDeadline(now: Date): Promise<
    Array<{
      organizationId: string;
      verificationDeadline: Date | null;
      organization: { name: string };
    }>
  > {
    return this.prisma.organizationVerification.findMany({
      where: {
        status: {
          in: [
            'PENDING_VERIFICATION',
            'UNDER_REVIEW',
            'ACTION_REQUIRED',
          ] as OrganizationVerificationStatus[],
        },
        verificationDeadline: { lt: now },
      },
      select: {
        organizationId: true,
        verificationDeadline: true,
        organization: { select: { name: true } },
      },
    });
  }
}
