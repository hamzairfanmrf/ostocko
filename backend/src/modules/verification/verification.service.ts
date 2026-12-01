import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  AuditAction,
  ActivityAction,
  ActivityCategory,
  OrganizationStatus,
  OrganizationVerificationActivationPolicy,
  OrganizationVerificationStatus,
  NotificationType,
  VerificationDocumentReviewStatus,
  VerificationDocumentType,
} from '@db';
import type { Prisma } from '@db';
import { raise } from '@/common/errors/app-errors';
import {
  buildPaginationParams,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import { PrismaService } from '@/prisma/prisma.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { OrganizationVerificationAccessService } from '@/common/services/organization-verification-access.service';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { PlatformSettingsRepository } from '@/repositories/platform-settings.repository';
import { OrganizationVerificationRepository } from '@/repositories/organization-verification.repository';
import { AuditLogRepository } from '@/repositories/audit-log.repository';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import type { NotificationEmailData } from '@/modules/email/templates';
import {
  FILE_STORAGE_PROVIDER,
  type FileStorageProvider,
  type MulterFile,
} from '@/modules/uploads/storage/storage.interface';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { ListVerificationsQueryDto } from './dto/list-verifications-query.dto';
import type { ListVerificationHistoryQueryDto } from './dto/list-verification-history-query.dto';
import type { UpdateVerificationPolicyDto } from './dto/update-verification-policy.dto';
import {
  buildAdminVerificationResponse,
  buildVerificationStatusResponse,
  missingProfileFields,
} from './verification.serializers';
import {
  VERIFICATION_DOCUMENT_MAX_SIZE,
  VERIFICATION_DOCUMENT_MIME,
  VERIFICATION_DOCUMENT_TYPES,
  VERIFICATION_TRANSITIONS,
} from './verification.constants';

const ALLOWED_VERIFICATION_SORT = new Set([
  'createdAt',
  'updatedAt',
  'name',
  'status',
  'type',
]);

const VERIFICATION_DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

const ALLOWED_VERIFICATION_HISTORY_SORT = new Set(['createdAt']);

const PENDING_STATUSES: OrganizationVerificationStatus[] = [
  OrganizationVerificationStatus.PENDING_VERIFICATION,
  OrganizationVerificationStatus.UNDER_REVIEW,
  OrganizationVerificationStatus.ACTION_REQUIRED,
];

const VERIFICATION_ENTITY = 'OrganizationVerification';
const DOCUMENT_ENTITY = 'VerificationDocument';
const POLICY_ENTITY = 'OrganizationVerificationPolicy';

@Injectable()
export class VerificationService {
  private readonly logger = new Logger(VerificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly orgRepo: OrganizationRepository,
    private readonly verificationRepo: OrganizationVerificationRepository,
    private readonly settingsRepo: PlatformSettingsRepository,
    private readonly settingsCache: SettingsCacheService,
    private readonly accessService: OrganizationVerificationAccessService,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
    private readonly auditRepo: AuditLogRepository,
    @Inject(FILE_STORAGE_PROVIDER)
    private readonly storage: FileStorageProvider,
  ) {}

  // -------------------------------------------------------------------------
  // Org-facing
  // -------------------------------------------------------------------------

  /** Full verification context for the current organization. */
  async getStatus(orgId: string) {
    const [org, settings] = await Promise.all([
      this.orgRepo.findById(orgId),
      this.settingsCache.getSettings(),
    ]);
    if (!org) raise('ORG_NOT_FOUND');

    // Verification is a core capability — the record is materialized lazily
    // for every org so they can start (or continue) verification at any time,
    // regardless of whether the platform currently requires it.
    await this.ensureVerification(orgId, settings);

    const [verification, requirements] = await Promise.all([
      this.verificationRepo.findVerificationByOrgId(orgId),
      this.verificationRepo.findRequirements(),
    ]);

    const access = await this.accessService.evaluate({
      verification: verification
        ? {
            status: verification.status,
            verificationDeadline: verification.verificationDeadline,
          }
        : undefined,
    });

    return buildVerificationStatusResponse({
      profile: org,
      verification,
      documents: verification?.documents ?? [],
      requirements,
      verificationEnabled: settings.organizationVerificationEnabled,
      activationPolicy:
        settings.organizationVerificationActivationPolicy ===
        OrganizationVerificationActivationPolicy.GRACE_PERIOD
          ? 'GRACE_PERIOD'
          : 'IMMEDIATE',
      gracePeriodDays: settings.organizationVerificationGracePeriodDays,
      marketplaceAllowed: access.marketplaceAllowed,
      effectiveVerificationDeadline: access.verificationDeadline,
    });
  }

  /**
   * Submit the organization for verification. Validates that the profile is
   * complete and a document number has been provided for every currently-
   * REQUIRED enabled document (file uploads are optional), then moves
   * PENDING_VERIFICATION → UNDER_REVIEW (or ACTION_REQUIRED → UNDER_REVIEW on
   * resubmission). Returns structured validation details when requirements are
   * missing.
   */
  async submitForVerification(orgId: string) {
    const settings = await this.settingsCache.getSettings();

    const org = await this.orgRepo.findById(orgId);
    if (!org) raise('ORG_NOT_FOUND');

    await this.ensureVerification(orgId, settings);
    const [verification, requirements] = await Promise.all([
      this.verificationRepo.findVerificationByOrgId(orgId),
      this.verificationRepo.findRequirements(),
    ]);
    if (!verification) raise('VERIFICATION_STATE_INVALID');

    if (verification.status === OrganizationVerificationStatus.UNDER_REVIEW) {
      raise('VERIFICATION_ALREADY_SUBMITTED');
    }
    if (verification.status === OrganizationVerificationStatus.VERIFIED) {
      raise('VERIFICATION_ALREADY_VERIFIED');
    }
    if (
      verification.status !==
        OrganizationVerificationStatus.PENDING_VERIFICATION &&
      verification.status !== OrganizationVerificationStatus.ACTION_REQUIRED
    ) {
      raise('VERIFICATION_STATE_INVALID');
    }

    const missingFields = missingProfileFields(org);
    const requiredTypes = VERIFICATION_DOCUMENT_TYPES.filter((type) => {
      const req = requirements.find((r) => r.documentType === type);
      return req?.enabled && req.requirement === 'REQUIRED';
    });
    const missingDocuments = requiredTypes.filter(
      (type) =>
        !verification.documents.some(
          (d) => d.documentType === type && hasDocumentNumber(d.documentNumber),
        ),
    );

    if (missingFields.length > 0 || missingDocuments.length > 0) {
      raise('VERIFICATION_REQUIREMENTS_INCOMPLETE', {
        details: { missingProfileFields: missingFields, missingDocuments },
      });
    }

    await this.verificationRepo.updateVerification(orgId, {
      status: OrganizationVerificationStatus.UNDER_REVIEW,
      submittedAt: new Date(),
      actionRequiredReason: null,
    });

    await this.notifyVerificationEvent(
      orgId,
      NotificationType.VERIFICATION_SUBMITTED,
      'Verification submitted',
      `Your organization verification has been submitted for review (${org.name}).`,
    );

    return this.getStatus(orgId);
  }

  /**
   * Save a verification document for the current organization. The document
   * number is the primary requirement; the file is optional (a lost document
   * can still be verified via its number). At least one of the two must be
   * provided.
   */
  async uploadDocument(
    orgId: string,
    documentType: VerificationDocumentType,
    documentNumber: string | undefined,
    file?: MulterFile,
  ) {
    const settings = await this.settingsCache.getSettings();

    const verification = await this.ensureVerification(orgId, settings);
    const wasVerified =
      verification.status === OrganizationVerificationStatus.VERIFIED;
    if (
      verification.status !==
        OrganizationVerificationStatus.PENDING_VERIFICATION &&
      verification.status !== OrganizationVerificationStatus.ACTION_REQUIRED &&
      !wasVerified
    ) {
      raise('VERIFICATION_DOCUMENTS_LOCKED');
    }

    const requirement =
      await this.verificationRepo.findRequirementByType(documentType);
    if (!requirement) {
      raise('VERIFICATION_DOCUMENT_DISABLED');
    }

    // A requirement that is not enabled is treated as optional: the document
    // still appears in the flow and can be uploaded, but it never blocks
    // submission.

    const number =
      typeof documentNumber === 'string' ? documentNumber.trim() : '';

    if (!number && !file) {
      raise('VERIFICATION_DOCUMENT_REQUIRED');
    }

    let fileFields: {
      fileName?: string;
      fileKey?: string;
      fileSize?: number;
      mimeType?: string;
    } = {};
    if (file) {
      if (!VERIFICATION_DOCUMENT_MIME.has(file.mimetype)) {
        raise('INVALID_FILE_TYPE');
      }
      if (file.size > VERIFICATION_DOCUMENT_MAX_SIZE) raise('FILE_TOO_LARGE');

      const meta = await this.storage.upload({
        filename: file.originalname,
        contentType: file.mimetype,
        data: file.buffer,
      });
      fileFields = {
        fileName: file.originalname,
        fileKey: meta.id,
        fileSize: file.size,
        mimeType: file.mimetype,
      };
    }

    const doc = await this.verificationRepo.upsertDocument(orgId, {
      verificationId: verification.id,
      documentType,
      documentNumber: number || undefined,
      ...fileFields,
    });

    // A verified org changing a document must go through re-verification.
    if (wasVerified) {
      await this.revertVerifiedToPending(orgId, settings);
    }

    this.logger.log(
      `Verification document saved org=${orgId} type=${documentType} number=${number ? 'yes' : 'no'} file=${file ? 'yes' : 'no'}`,
    );
    return doc;
  }

  /**
   * Remove an uploaded document (allowed while pending, action-required, or
   * verified). Removing a REQUIRED document from a verified org also triggers
   * re-verification since the org no longer meets the verified criteria.
   */
  async removeDocument(orgId: string, documentId: string) {
    const verification =
      await this.verificationRepo.findVerificationByOrgId(orgId);
    if (!verification) raise('VERIFICATION_DOCUMENT_NOT_FOUND');

    const wasVerified =
      verification.status === OrganizationVerificationStatus.VERIFIED;
    if (
      verification.status !==
        OrganizationVerificationStatus.PENDING_VERIFICATION &&
      verification.status !== OrganizationVerificationStatus.ACTION_REQUIRED &&
      !wasVerified
    ) {
      raise('VERIFICATION_DOCUMENTS_LOCKED');
    }

    const doc = await this.verificationRepo.findDocumentInOrg(
      documentId,
      orgId,
    );
    if (!doc) raise('VERIFICATION_DOCUMENT_NOT_FOUND');

    await this.verificationRepo.deleteDocument(documentId, orgId);

    // Remove the stored file from the shared file service. Best-effort: the
    // document row is already gone, so a file-service outage must not fail the
    // request (remove() is also idempotent for already-missing files).
    if (doc.fileKey) {
      try {
        await this.storage.remove(doc.fileKey);
      } catch (err) {
        this.logger.warn(
          `Failed to delete verification file key=${doc.fileKey}: ${
            err instanceof Error ? err.message : 'unknown error'
          }`,
        );
      }
    }

    if (wasVerified) {
      const requirement = await this.verificationRepo.findRequirementByType(
        doc.documentType,
      );
      if (requirement?.enabled && requirement.requirement === 'REQUIRED') {
        const settings = await this.settingsCache.getSettings();
        await this.revertVerifiedToPending(orgId, settings);
      }
    }
    return { message: 'Verification document removed' };
  }

  /** Stream an org's own verification document bytes. */
  async readDocumentFile(
    orgId: string,
    documentId: string,
  ): Promise<{ data: Buffer; mime: string }> {
    const doc = await this.verificationRepo.findDocumentInOrg(
      documentId,
      orgId,
    );
    if (!doc || !doc.fileKey) raise('VERIFICATION_DOCUMENT_NOT_FOUND');
    return this.readDocumentBytes(doc.fileKey, doc.mimeType);
  }

  /** Stream a verification document file for admin review (scoped to an org). */
  async readDocumentFileAdmin(
    documentId: string,
    orgId: string,
  ): Promise<{ data: Buffer; mime: string }> {
    const doc = await this.verificationRepo.findDocumentInOrg(
      documentId,
      orgId,
    );
    if (!doc || !doc.fileKey) raise('VERIFICATION_DOCUMENT_NOT_FOUND');
    return this.readDocumentBytes(doc.fileKey, doc.mimeType);
  }

  private async readDocumentBytes(
    fileKey: string,
    mimeType?: string | null,
  ): Promise<{ data: Buffer; mime: string }> {
    try {
      const data = await this.storage.read(fileKey);
      return { data, mime: mimeType ?? 'application/octet-stream' };
    } catch (err) {
      // A missing remote file is reported as VERIFICATION_DOCUMENT_NOT_FOUND;
      // genuine file-service failures keep their original (502) status.
      if (err instanceof NotFoundException) {
        raise('VERIFICATION_DOCUMENT_NOT_FOUND');
      }
      throw err;
    }
  }

  // -------------------------------------------------------------------------
  // Admin — list / view
  // -------------------------------------------------------------------------

  /** List organizations filtered by verification status (paginated). */
  async listOrganizations(query: ListVerificationsQueryDto) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_VERIFICATION_SORT,
    );
    const hasExplicitSort =
      !!query.sortBy && ALLOWED_VERIFICATION_SORT.has(query.sortBy);
    const priorityOrderBy: Prisma.OrganizationOrderByWithRelationInput[] = [
      { verification: { submittedAt: 'desc' } },
      { createdAt: 'desc' },
    ];
    const [rows, total] = await this.verificationRepo.findVerificationPage(
      {
        search: query.search,
        status: query.status,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: resolveDateField(query.dateField, VERIFICATION_DATE_FIELDS),
      },
      { orderBy: hasExplicitSort ? orderBy : priorityOrderBy, skip, take },
    );
    const data = rows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      status: row.verification?.status ?? null,
      submittedAt: row.verification?.submittedAt?.toISOString() ?? null,
      verifiedAt: row.verification?.verifiedAt?.toISOString() ?? null,
      verificationDeadline:
        row.verification?.verificationDeadline?.toISOString() ?? null,
      owner: row.owner ?? null,
    }));
    return toPaginatedResult(data, total, page, limit);
  }

  /** Full admin view of an organization's profile + verification state. */
  async getOrganizationVerification(orgId: string) {
    const org = await this.orgRepo.findByIdForAdmin(orgId);
    if (!org) raise('ORG_NOT_FOUND');
    const [verification, requirements] = await Promise.all([
      this.verificationRepo.findVerificationByOrgId(orgId),
      this.verificationRepo.findRequirements(),
    ]);
    return buildAdminVerificationResponse(org, verification, requirements);
  }

  /** Paginated audit trail for an organization's verification (newest first). */
  async getVerificationHistory(
    orgId: string,
    query: ListVerificationHistoryQueryDto,
  ) {
    const org = await this.orgRepo.findByIdForAdmin(orgId);
    if (!org) raise('ORG_NOT_FOUND');
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_VERIFICATION_HISTORY_SORT,
    );
    const [entries, total] = await this.auditRepo.findByEntityPage(
      VERIFICATION_ENTITY,
      orgId,
      orgId,
      { orderBy, skip, take, search: query.search },
    );
    const data = entries.map((entry) => ({
      id: entry.id,
      action: entry.action,
      createdAt: entry.createdAt.toISOString(),
      user: entry.user
        ? {
            id: entry.user.id,
            firstName: entry.user.firstName,
            lastName: entry.user.lastName,
          }
        : null,
      changes: (entry.changes as Record<string, unknown> | null) ?? null,
    }));
    return toPaginatedResult(data, total, page, limit);
  }

  // -------------------------------------------------------------------------
  // Admin — review actions
  // -------------------------------------------------------------------------

  /** Approve / verify an organization (any pre-verified state → VERIFIED). */
  async approve(admin: AuthenticatedUser, orgId: string) {
    const org =
      typeof (
        this.orgRepo as unknown as {
          findAnyById?: (id: string) => Promise<unknown>;
        }
      ).findAnyById === 'function'
        ? await (
            this.orgRepo as unknown as {
              findAnyById: (id: string) => Promise<unknown>;
            }
          ).findAnyById(orgId)
        : await this.orgRepo.findById(orgId);
    if (!org) raise('ORG_NOT_FOUND');

    let verification =
      await this.verificationRepo.findVerificationByOrgId(orgId);
    if (!verification) {
      const settings = await this.settingsCache.getSettings();
      verification = await this.ensureVerification(orgId, settings);
    }
    if (verification.status === OrganizationVerificationStatus.VERIFIED) {
      return { status: verification.status };
    }
    this.assertTransition(
      verification.status,
      OrganizationVerificationStatus.VERIFIED,
    );

    const updated = await this.verificationRepo.updateVerification(orgId, {
      status: OrganizationVerificationStatus.VERIFIED,
      verifiedAt: new Date(),
      reviewedBy: admin.id,
      actionRequiredReason: null,
      suspendedReason: null,
    });

    await this.auditRepo.record({
      action: AuditAction.APPROVE,
      entity: VERIFICATION_ENTITY,
      entityId: orgId,
      organizationId: orgId,
      userId: admin.id,
      changes: { from: verification.status, to: 'VERIFIED' },
    });
    await this.notifyVerificationEvent(
      orgId,
      NotificationType.ORGANIZATION_VERIFIED,
      'Organization verified',
      'Your organization has been verified and can now use all marketplace features.',
    );

    await this.activities.record({
      category: ActivityCategory.VERIFICATION,
      action: ActivityAction.VERIFIED,
      title: 'Organization verified',
      message: 'The organization passed verification',
      organizationId: orgId,
      actor: admin,
      data: { organizationId: orgId },
      entityType: 'organization',
      entityId: orgId,
    });

    return { status: updated.status };
  }

  /** Request changes (UNDER_REVIEW → ACTION_REQUIRED) with an optional reason. */
  async requestChanges(
    admin: AuthenticatedUser,
    orgId: string,
    reason?: string,
  ) {
    const verification =
      await this.verificationRepo.findVerificationByOrgId(orgId);
    if (!verification) raise('VERIFICATION_ORG_NOT_PENDING');
    this.assertTransition(
      verification.status,
      OrganizationVerificationStatus.ACTION_REQUIRED,
    );

    const trimmed = typeof reason === 'string' ? reason.trim() : '';

    const updated = await this.verificationRepo.updateVerification(orgId, {
      status: OrganizationVerificationStatus.ACTION_REQUIRED,
      actionRequiredReason: trimmed || null,
      reviewedBy: admin.id,
    });

    await this.auditRepo.record({
      action: AuditAction.REQUEST_CHANGES,
      entity: VERIFICATION_ENTITY,
      entityId: orgId,
      organizationId: orgId,
      userId: admin.id,
      changes: {
        from: verification.status,
        to: 'ACTION_REQUIRED',
        reason: trimmed || null,
      },
    });
    await this.notifyVerificationEvent(
      orgId,
      NotificationType.VERIFICATION_ACTION_REQUIRED,
      'Action required on your verification',
      trimmed || 'Your verification submission has been sent back for changes.',
      { reason: trimmed || undefined },
    );

    await this.activities.record({
      category: ActivityCategory.VERIFICATION,
      action: ActivityAction.ACTION_REQUIRED,
      title: 'Verification action required',
      message: trimmed || 'Verification was sent back for changes',
      organizationId: orgId,
      actor: admin,
      data: { organizationId: orgId, reason: trimmed || null },
      entityType: 'organization',
      entityId: orgId,
    });

    return { status: updated.status, actionRequiredReason: trimmed || null };
  }

  /** Suspend an organization (the single denial-of-access state). */
  async suspend(admin: AuthenticatedUser, orgId: string, reason: string) {
    const verification =
      await this.verificationRepo.findVerificationByOrgId(orgId);
    if (!verification) raise('VERIFICATION_ORG_NOT_PENDING');
    this.assertTransition(
      verification.status,
      OrganizationVerificationStatus.SUSPENDED,
    );

    const updated = await this.verificationRepo.updateVerification(orgId, {
      status: OrganizationVerificationStatus.SUSPENDED,
      suspendedAt: new Date(),
      suspendedReason: reason,
      reviewedBy: admin.id,
    });

    // Keep Organization.status in sync so list/profile badges and
    // supplier-discovery (status:'ACTIVE' filter) reflect the suspension.
    try {
      await this.prisma.organization.update({
        where: { id: orgId },
        data: { status: OrganizationStatus.SUSPENDED, suspendedAt: new Date() },
      });
    } catch {
      // best-effort status sync; ignore errors
      void 0;
    }

    await this.auditRepo.record({
      action: AuditAction.SUSPEND,
      entity: VERIFICATION_ENTITY,
      entityId: orgId,
      organizationId: orgId,
      userId: admin.id,
      changes: { from: verification.status, to: 'SUSPENDED', reason },
    });
    await this.notifyVerificationEvent(
      orgId,
      NotificationType.ORGANIZATION_SUSPENDED,
      'Organization suspended',
      reason,
      { reason },
    );

    await this.activities.record({
      category: ActivityCategory.VERIFICATION,
      action: ActivityAction.SUSPENDED,
      title: 'Organization suspended',
      message: reason,
      organizationId: orgId,
      actor: admin,
      data: { organizationId: orgId, reason },
      entityType: 'organization',
      entityId: orgId,
    });

    return { status: updated.status, suspendedReason: reason };
  }

  /**
   * Unsuspend (SUSPENDED → recovery). Orgs that had passed verification are
   * restored to VERIFIED; orgs that were suspended before passing go back to
   * PENDING_VERIFICATION and must re-submit.
   */
  async unsuspend(admin: AuthenticatedUser, orgId: string) {
    const verification =
      await this.verificationRepo.findVerificationByOrgId(orgId);
    if (!verification) raise('VERIFICATION_ORG_NOT_PENDING');
    if (verification.status !== OrganizationVerificationStatus.SUSPENDED)
      raise('VERIFICATION_STATE_INVALID');

    const to = verification.verifiedAt
      ? OrganizationVerificationStatus.VERIFIED
      : OrganizationVerificationStatus.PENDING_VERIFICATION;
    this.assertTransition(verification.status, to);

    const updated = await this.verificationRepo.updateVerification(orgId, {
      status: to,
      ...(to === OrganizationVerificationStatus.VERIFIED
        ? { verifiedAt: new Date() }
        : { verifiedAt: null }),
      suspendedReason: null,
      suspendedAt: null,
      reviewedBy: admin.id,
    });

    // Restore Organization.status if it was left as SUSPENDED by the
    // companion update in suspend(). Unsuspend to VERIFIED => ACTIVE;
    // unsuspend to PENDING_VERIFICATION => also ACTIVE so TenantGuard
    // can enforce verification-specific gating rather than a stale
    // organization-level suspension.
    try {
      const org = await this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { status: true },
      });
      if (org?.status === OrganizationStatus.SUSPENDED) {
        await this.prisma.organization.update({
          where: { id: orgId },
          data: { status: OrganizationStatus.ACTIVE, suspendedAt: null },
        });
      }
    } catch {
      // best-effort status restore; ignore errors
      void 0;
    }

    await this.auditRepo.record({
      action: AuditAction.UPDATE,
      entity: VERIFICATION_ENTITY,
      entityId: orgId,
      organizationId: orgId,
      userId: admin.id,
      changes: { from: verification.status, to },
    });
    await this.notifyVerificationEvent(
      orgId,
      to === OrganizationVerificationStatus.VERIFIED
        ? NotificationType.ORGANIZATION_VERIFIED
        : NotificationType.VERIFICATION_ACTION_REQUIRED,
      to === OrganizationVerificationStatus.VERIFIED
        ? 'Organization re-verified'
        : 'Verification reopened',
      to === OrganizationVerificationStatus.VERIFIED
        ? 'Your organization has been re-verified and marketplace access is restored.'
        : 'Your organization was suspended before verification. Please re-submit your verification documents.',
    );

    return { status: updated.status };
  }

  /**
   * Controlled re-verification (VERIFIED → PENDING_VERIFICATION) used when the
   * document policy changes. The org must re-submit; its prior verifiedAt is
   * kept as history and marketplace access is revoked until it re-verifies.
   */
  async reverify(admin: AuthenticatedUser, orgId: string) {
    const verification =
      await this.verificationRepo.findVerificationByOrgId(orgId);
    if (!verification) raise('VERIFICATION_ORG_NOT_PENDING');
    this.assertTransition(
      verification.status,
      OrganizationVerificationStatus.PENDING_VERIFICATION,
    );

    const updated = await this.verificationRepo.updateVerification(orgId, {
      status: OrganizationVerificationStatus.PENDING_VERIFICATION,
      actionRequiredReason: null,
      reviewedBy: admin.id,
    });

    await this.auditRepo.record({
      action: AuditAction.UPDATE,
      entity: VERIFICATION_ENTITY,
      entityId: orgId,
      organizationId: orgId,
      userId: admin.id,
      changes: { from: verification.status, to: 'PENDING_VERIFICATION' },
    });
    await this.notifyVerificationEvent(
      orgId,
      NotificationType.VERIFICATION_ACTION_REQUIRED,
      'Re-verification required',
      'Your organization must re-submit its verification documents.',
    );

    return { status: updated.status };
  }

  /** Admin review of a single document (approve / reject with reason). */
  async reviewDocument(
    admin: AuthenticatedUser,
    documentId: string,
    action: 'APPROVE' | 'REJECT',
    reason?: string,
    orgId?: string,
  ) {
    const doc = orgId
      ? await this.verificationRepo.findDocumentInOrg(documentId, orgId)
      : await this.verificationRepo.findDocumentById(documentId);
    if (!doc) raise('VERIFICATION_DOCUMENT_NOT_FOUND');

    const reviewStatus =
      action === 'APPROVE'
        ? VerificationDocumentReviewStatus.APPROVED
        : VerificationDocumentReviewStatus.REJECTED;

    const trimmed = typeof reason === 'string' ? reason.trim() : '';

    const updated = await this.verificationRepo.reviewDocument(documentId, {
      reviewStatus,
      reviewedBy: admin.id,
      rejectionReason: action === 'REJECT' ? trimmed || null : null,
    });

    await this.auditRepo.record({
      action: action === 'APPROVE' ? AuditAction.APPROVE : AuditAction.REJECT,
      entity: DOCUMENT_ENTITY,
      entityId: documentId,
      organizationId: doc.organizationId,
      userId: admin.id,
      changes: { documentType: doc.documentType, reviewStatus },
    });

    return updated;
  }

  // -------------------------------------------------------------------------
  // Admin — policy configuration
  // -------------------------------------------------------------------------

  /** Current verification policy + document requirements. */
  async getPolicy() {
    const [settings, requirements] = await Promise.all([
      this.settingsCache.getSettings(),
      this.verificationRepo.findRequirements(),
    ]);
    return {
      verificationEnabled: settings.organizationVerificationEnabled,
      activationPolicy:
        settings.organizationVerificationActivationPolicy ===
        OrganizationVerificationActivationPolicy.GRACE_PERIOD
          ? 'GRACE_PERIOD'
          : 'IMMEDIATE',
      gracePeriodDays: settings.organizationVerificationGracePeriodDays,
      documents: VERIFICATION_DOCUMENT_TYPES.map((documentType) => {
        const requirement = requirements.find(
          (r) => r.documentType === documentType,
        );
        return {
          documentType,
          requirement: requirement?.requirement ?? null,
          enabled: requirement?.enabled ?? false,
        };
      }),
    };
  }

  /**
   * Update the verification policy. Handles the enable transition (backfill of
   * existing organizations per the activation policy) and document requirement
   * upserts. Existing uploads are never deleted. Already-VERIFIED orgs are not
   * auto-revoked — re-verification is a controlled admin action.
   */
  async updatePolicy(
    admin: AuthenticatedUser,
    dto: UpdateVerificationPolicyDto,
  ) {
    const current = (await this.settingsRepo.findFirst()) ?? null;

    const verificationEnabled =
      dto.verificationEnabled ??
      current?.organizationVerificationEnabled ??
      false;
    const activationPolicy =
      dto.activationPolicy ??
      current?.organizationVerificationActivationPolicy ??
      'IMMEDIATE';
    const gracePeriodDays =
      dto.gracePeriodDays ??
      current?.organizationVerificationGracePeriodDays ??
      30;

    if (activationPolicy === 'GRACE_PERIOD' && gracePeriodDays <= 0) {
      raise('VERIFICATION_POLICY_REQUIRED');
    }

    await this.settingsRepo.upsert({
      organizationVerificationEnabled: verificationEnabled,
      organizationVerificationActivationPolicy: activationPolicy,
      organizationVerificationGracePeriodDays: gracePeriodDays,
    });

    if (dto.documents && dto.documents.length > 0) {
      for (const doc of dto.documents) {
        await this.verificationRepo.upsertRequirement(doc.documentType, {
          requirement: doc.requirement,
          enabled: doc.enabled,
          updatedBy: admin.id,
        });
      }

      // Verification state is derived from the document process. Any org whose
      // status is VERIFIED but that no longer provides every now-REQUIRED
      // document is moved back to PENDING_VERIFICATION so it must re-verify.
      await this.reconcileVerifiedOrganizations(
        activationPolicy,
        gracePeriodDays,
      );
    }

    // Backfill existing organizations when verification is first enabled.
    if (
      current?.organizationVerificationEnabled === false &&
      verificationEnabled
    ) {
      await this.backfillExistingOrganizations(
        activationPolicy,
        gracePeriodDays,
      );
    }

    await this.settingsCache.invalidateCache();

    const after = {
      verificationEnabled,
      activationPolicy,
      gracePeriodDays,
      ...(dto.documents
        ? {
            documents: dto.documents.map((d) => ({
              documentType: d.documentType,
              requirement: d.requirement,
              enabled: d.enabled ?? true,
            })),
          }
        : {}),
    };

    await this.auditRepo.record({
      action: AuditAction.UPDATE,
      entity: POLICY_ENTITY,
      entityId: POLICY_ENTITY,
      organizationId: null,
      userId: admin.id,
      changes: {
        before: {
          verificationEnabled:
            current?.organizationVerificationEnabled ?? false,
          activationPolicy:
            current?.organizationVerificationActivationPolicy ?? 'IMMEDIATE',
          gracePeriodDays:
            current?.organizationVerificationGracePeriodDays ?? null,
        },
        after,
      },
    });

    return this.getPolicy();
  }

  // -------------------------------------------------------------------------
  // Internal helpers
  // -------------------------------------------------------------------------

  /** Create a verification record for an org when verification is enabled. */
  async ensureVerification(
    orgId: string,
    settings: {
      organizationVerificationActivationPolicy: OrganizationVerificationActivationPolicy;
      organizationVerificationGracePeriodDays: number | null;
    },
  ) {
    const deadline =
      settings.organizationVerificationActivationPolicy ===
      OrganizationVerificationActivationPolicy.GRACE_PERIOD
        ? new Date(
            Date.now() +
              (settings.organizationVerificationGracePeriodDays ?? 30) *
                24 *
                60 *
                60 *
                1000,
          )
        : null;
    return this.verificationRepo.ensureVerification(orgId, {
      status: OrganizationVerificationStatus.PENDING_VERIFICATION,
      verificationDeadline: deadline,
    });
  }

  private assertTransition(
    from: OrganizationVerificationStatus,
    to: OrganizationVerificationStatus,
  ): void {
    const allowed = VERIFICATION_TRANSITIONS[from] ?? [];
    if (!allowed.includes(to)) raise('VERIFICATION_STATE_INVALID');
  }

  private async notifyVerificationEvent(
    orgId: string,
    type: NotificationType,
    title: string,
    message: string,
    data?: NotificationEmailData,
  ): Promise<void> {
    let orgName = data?.orgName;
    if (!orgName) {
      const org = await this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { name: true },
      });
      orgName = org?.name;
    }
    await this.notifications.notifyOrgAdmins({
      organizationId: orgId,
      type,
      title,
      message,
      data: { ...(data ?? {}), orgName },
      emailMode: 'immediate',
    });
  }

  /**
   * VERIFIED → PENDING_VERIFICATION when a verified org changes its documents.
   * A fresh grace deadline per the activation policy keeps the org accessible
   * while it re-submits, so its documents become the source of truth again.
   */
  private async revertVerifiedToPending(
    orgId: string,
    settings: {
      organizationVerificationActivationPolicy: OrganizationVerificationActivationPolicy;
      organizationVerificationGracePeriodDays: number | null;
    },
  ): Promise<void> {
    const deadline =
      settings.organizationVerificationActivationPolicy ===
      OrganizationVerificationActivationPolicy.GRACE_PERIOD
        ? new Date(
            Date.now() +
              (settings.organizationVerificationGracePeriodDays ?? 30) *
                24 *
                60 *
                60 *
                1000,
          )
        : null;

    await this.verificationRepo.updateVerification(orgId, {
      status: OrganizationVerificationStatus.PENDING_VERIFICATION,
      verificationDeadline: deadline,
      actionRequiredReason: null,
    });

    await this.notifyVerificationEvent(
      orgId,
      NotificationType.VERIFICATION_ACTION_REQUIRED,
      'Verification required again',
      'Your verification documents changed, so your organization must be re-verified. Please review and re-submit for verification.',
    );

    this.logger.log(
      `Verification reverted to pending org=${orgId} (documents changed by verified org)`,
    );
  }

  /**
   * Keeps the VERIFIED state consistent with the current document policy.
   * Verification is derived from the document process — never from a toggle.
   * Any organization whose status is VERIFIED but that no longer provides a
   * number for every enabled REQUIRED document is moved back to
   * PENDING_VERIFICATION (with a fresh grace deadline per the activation
   * policy) so it must re-submit for verification. SUSPENDED orgs are never
   * modified.
   */
  private async reconcileVerifiedOrganizations(
    activationPolicy: string,
    gracePeriodDays: number,
  ): Promise<void> {
    const requirements = await this.verificationRepo.findRequirements();
    const requiredTypes = VERIFICATION_DOCUMENT_TYPES.filter((type) => {
      const req = requirements.find((r) => r.documentType === type);
      return req?.enabled && req.requirement === 'REQUIRED';
    });

    if (requiredTypes.length === 0) return;

    const verifiedOrgs = await this.prisma.organization.findMany({
      where: {
        deletedAt: null,
        verification: { status: OrganizationVerificationStatus.VERIFIED },
      },
      select: {
        id: true,
        verification: {
          select: {
            documents: {
              select: { documentType: true, documentNumber: true },
            },
          },
        },
      },
    });

    const toReverify = verifiedOrgs.filter((org) =>
      requiredTypes.some(
        (type) =>
          !org.verification?.documents.some(
            (d) =>
              d.documentType === type && hasDocumentNumber(d.documentNumber),
          ),
      ),
    );

    if (toReverify.length === 0) return;

    const deadline =
      activationPolicy === 'GRACE_PERIOD'
        ? new Date(Date.now() + gracePeriodDays * 24 * 60 * 60 * 1000)
        : null;

    await this.prisma.organizationVerification.updateMany({
      where: { organizationId: { in: toReverify.map((o) => o.id) } },
      data: {
        status: OrganizationVerificationStatus.PENDING_VERIFICATION,
        verificationDeadline: deadline,
        actionRequiredReason: null,
        suspendedReason: null,
      },
    });

    this.logger.log(
      `Verification reconcile: unverified=${toReverify.length} orgs falling behind required documents`,
    );
  }

  /**
   * One-time backfill when verification is first enabled. Every existing
   * (non-deleted) organization without a verification record gets one with
   * status PENDING_VERIFICATION and a deadline per the activation policy
   * (GRACE_PERIOD → now + days; IMMEDIATE → null). Already-pending orgs with a
   * missing deadline under GRACE_PERIOD also receive one. VERIFIED / SUSPENDED
   * orgs are never modified.
   */
  private async backfillExistingOrganizations(
    activationPolicy: string,
    gracePeriodDays: number,
  ): Promise<void> {
    const [orgIds, existing] = await Promise.all([
      this.prisma.organization.findMany({
        where: { deletedAt: null },
        select: { id: true },
      }),
      this.prisma.organizationVerification.findMany({
        select: {
          organizationId: true,
          status: true,
          verificationDeadline: true,
        },
      }),
    ]);

    const existingByOrg = new Map(existing.map((v) => [v.organizationId, v]));

    const deadline =
      activationPolicy === 'GRACE_PERIOD'
        ? new Date(Date.now() + gracePeriodDays * 24 * 60 * 60 * 1000)
        : null;

    const toCreate = orgIds
      .filter((org) => !existingByOrg.has(org.id))
      .map((org) => ({
        organizationId: org.id,
        status: OrganizationVerificationStatus.PENDING_VERIFICATION,
        verificationDeadline: deadline,
      }));

    const toGrantGrace = existing
      .filter(
        (v) =>
          PENDING_STATUSES.includes(v.status) &&
          v.verificationDeadline === null,
      )
      .map((v) => v.organizationId);

    await this.prisma.$transaction(async (tx) => {
      if (toCreate.length > 0) {
        await tx.organizationVerification.createMany({ data: toCreate });
      }
      if (toGrantGrace.length > 0 && deadline) {
        await tx.organizationVerification.updateMany({
          where: { organizationId: { in: toGrantGrace } },
          data: { verificationDeadline: deadline },
        });
      }
    });

    this.logger.log(
      `Verification backfill: created=${toCreate.length} grantedGrace=${toGrantGrace.length}`,
    );
  }
}

/** True when a non-blank document number has been stored. */
function hasDocumentNumber(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}
