import { Injectable, Logger } from '@nestjs/common';
import {
  ActivityAction,
  ActivityCategory,
  AuditAction,
  QuotationStatus,
  RfqStatus,
} from '@db';
import { raise } from '@/common/errors/app-errors';
import { PrismaService } from '@/prisma/prisma.service';
import {
  QuotationRepository,
  RfqRepository,
  SupplierInvitationRepository,
  AuditLogRepository,
} from '@/repositories';
import type { CreateQuotationItemInput } from '@/repositories/quotation.repository';
import { buildPaginationParams } from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import {
  requireOrgId,
  assertPharmacy,
  assertSupplier,
} from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import type { NotificationEmailData } from '@/modules/email/templates';
import { ComparisonRebuildService } from '@/modules/comparison/comparison-rebuild.service';
import { BillingPaywallService } from '@/modules/billing/billing-paywall.service';
import { FEATURE_KEYS } from '@/modules/billing/billing.constants';
import { assertTransition } from './quotation-status.machine';
import { deriveAvailability } from '@/common/helpers/availability.helpers';
import type { CreateQuotationDto } from './dto/create-quotation.dto';
import type { UpdateQuotationDto } from './dto/update-quotation.dto';
import type { ListQuotationQueryDto } from './dto/list-quotation-query.dto';

const ENTITY_QUOTATION = 'Quotation';
const ALLOWED_SORT = new Set(['createdAt', 'updatedAt', 'version']);

/** Max revision rounds allowed on an urgent RFQ (initial submission + N revisions). */
const URGENT_MAX_REVISIONS = 2;

const RFQ_QUOTABLE_STATUSES: RfqStatus[] = [
  RfqStatus.SENT,
  RfqStatus.IN_REVIEW,
];

type QuotedItem = CreateQuotationDto['items'][number];
type RfqForQuote = {
  id?: string;
  type?: 'STANDARD' | 'URGENT' | null;
  maxQuotations?: number | null;
  items: { id: string; quantity?: number }[];
};

function toDate(value?: string): Date | undefined {
  return value ? new Date(value) : undefined;
}

/**
 * Maps a quotation (with its full items) to the API contract consumed by the
 * frontend: DB field `freeQuantity` is exposed as `freeUnits`, and availability
 * is derived from the quoted `availableQuantity` vs the RFQ item's requested
 * quantity.
 */
function serializeQuotation<
  T extends {
    items?: Array<{
      freeQuantity?: number | null;
      availableQuantity?: number | null;
      rfqItem?: { quantity: number } | null;
    }> | null;
  },
>(quotation: T): T {
  return {
    ...quotation,
    items: (quotation.items ?? []).map((item) => ({
      ...item,
      freeUnits: item.freeQuantity ?? null,
      availability: deriveAvailability(
        item.availableQuantity,
        item.rfqItem?.quantity ?? 0,
      ),
    })),
  };
}

@Injectable()
export class QuotationService {
  private readonly logger = new Logger(QuotationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly quotationRepo: QuotationRepository,
    private readonly rfqRepo: RfqRepository,
    private readonly invitationRepo: SupplierInvitationRepository,
    private readonly auditRepo: AuditLogRepository,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
    private readonly comparisonRebuild: ComparisonRebuildService,
    private readonly paywall: BillingPaywallService,
  ) {}

  // -------------------------------------------------------------------------
  // Internal helpers
  // -------------------------------------------------------------------------

  /**
   * The organization's persisted base currency. All quotation items prepared by
   * an org are stamped with this value server-side, so pricing never drifts
   * with per-browser/client preferences.
   */
  private async getOrgCurrency(orgId: string): Promise<string> {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { currency: true },
    });
    return org?.currency ?? 'USD';
  }

  private toItemInput(i: QuotedItem): CreateQuotationItemInput {
    const anyItem = i as unknown as Record<string, unknown>;
    return {
      rfqItemId: i.rfqItemId,
      unitPrice: i.unitPrice,
      currency: i.currency,
      discountPercent: i.discountPercent,
      freeQuantity: i.freeQuantity ?? (anyItem.freeUnits as number | undefined),
      availableQuantity: i.availableQuantity,
      expiryDate: toDate(i.expiryDate),
      promoQuantity: i.promoQuantity,
      manufacturer: i.manufacturer,
      leadTimeDays: i.leadTimeDays,
      moq: i.moq,
      notes: i.notes,
    };
  }

  private validateQuotedItems(rfq: RfqForQuote, items: QuotedItem[]): void {
    const validIds = new Set(rfq.items.map((item) => item.id));
    const seen = new Set<string>();
    for (const item of items) {
      if (!validIds.has(item.rfqItemId)) raise('QUOTATION_INVALID_ITEM');
      if (seen.has(item.rfqItemId)) raise('QUOTATION_DUPLICATE_ITEM');
      seen.add(item.rfqItemId);
    }
  }

  /**
   * URGENT orders accept full-availability responses only: suppliers cannot
   * quote a partial quantity, mark the item unavailable, or impose an MOQ.
   * Delivery dates are simply not collected for urgent orders.
   */
  private assertUrgentItemRules(
    rfq: RfqForQuote,
    items: Array<Pick<QuotedItem, 'rfqItemId' | 'availableQuantity' | 'moq'>>,
  ): void {
    if (rfq.type !== 'URGENT') return;
    const qtyById = new Map(
      rfq.items.map((i) => [i.id, i.quantity ?? 0] as const),
    );
    for (const item of items) {
      if (item.moq != null && item.moq > 0) {
        raise('QUOTATION_URGENT_MOQ_NOT_ALLOWED');
      }
      if (item.availableQuantity != null) {
        const requested = qtyById.get(item.rfqItemId) ?? 0;
        if (deriveAvailability(item.availableQuantity, requested) !== 'FULL') {
          raise('QUOTATION_URGENT_FULL_AVAILABILITY_REQUIRED');
        }
      }
    }
  }

  /**
   * Enforce the URGENT maxQuotations cap: once the number of distinct
   * responding suppliers reaches the cap, no new quotations are accepted.
   * Suppliers who already responded may still revise their own quotation.
   */
  private async assertUrgentQuotationCapacity(
    rfqId: string,
    rfq: RfqForQuote,
    orgId: string,
  ): Promise<void> {
    if (rfq.type !== 'URGENT' || rfq.maxQuotations == null) return;
    const responding = await this.quotationRepo.countRespondingSuppliersForRfq(
      rfqId,
      { organizationId: orgId },
    );
    if (responding >= rfq.maxQuotations) {
      raise('QUOTATION_LIMIT_REACHED');
    }
  }

  private async checkRfqQuotable(rfqId: string, orgId: string) {
    const rfq = await this.rfqRepo.findByIdForSupplier(rfqId);
    if (!rfq || !RFQ_QUOTABLE_STATUSES.includes(rfq.status)) {
      raise('RFQ_NOT_FOUND');
    }

    const invitation = await this.invitationRepo.findForRfqAndSupplier(
      rfqId,
      orgId,
    );
    if (!invitation) raise('INVITATION_NOT_FOUND');
    if (invitation.status === 'DECLINED') {
      raise('INVITATION_ALREADY_RESPONDED');
    }

    if (rfq.deadline && new Date() > rfq.deadline) {
      raise('QUOTATION_DEADLINE_PASSED');
    }

    await this.assertUrgentQuotationCapacity(rfqId, rfq, orgId);

    return { rfq, invitation };
  }

  private async assertExistingDraft(id: string, orgId: string) {
    const existing = await this.quotationRepo.findByIdInOrg(id, orgId);
    if (!existing) raise('QUOTATION_NOT_FOUND');
    if (existing.status !== QuotationStatus.DRAFT) {
      raise('QUOTATION_NOT_EDITABLE');
    }
    return existing;
  }

  // -------------------------------------------------------------------------
  // DRAFT management
  // -------------------------------------------------------------------------

  /** Supplier creates a new DRAFT quotation. */
  async saveDraft(user: AuthenticatedUser, dto: CreateQuotationDto) {
    assertSupplier(user);
    const orgId = requireOrgId(user);

    const { rfq } = await this.checkRfqQuotable(dto.rfqId, orgId);

    // Check feature entitlement based on RFQ type
    const isUrgent = rfq.type === 'URGENT';
    const featureKey = isUrgent
      ? FEATURE_KEYS.URGENT_ORDER_QUOTATION
      : FEATURE_KEYS.QUOTATION;
    await this.paywall.assertFeatureAllowed(orgId, featureKey);

    this.validateQuotedItems(rfq, dto.items);
    this.assertUrgentItemRules(rfq, dto.items);

    const version =
      (await this.quotationRepo.latestVersionForSupplier(dto.rfqId, orgId)) + 1;

    const orgCurrency = await this.getOrgCurrency(orgId);

    const created = await this.prisma.$transaction(async (tx) => {
      const q = await this.quotationRepo.create(
        {
          rfqId: dto.rfqId,
          organizationId: orgId,
          createdById: user.id,
          version,
          status: QuotationStatus.DRAFT,
          notes: dto.notes,
          deliveryDate: toDate(dto.deliveryDate),
          validUntil: toDate(dto.validUntil),
          items: dto.items.map((i) => ({
            ...this.toItemInput(i),
            currency: orgCurrency,
          })),
        },
        tx,
      );

      await this.auditRepo.record(
        {
          action: AuditAction.CREATE,
          entity: ENTITY_QUOTATION,
          entityId: q.id,
          organizationId: orgId,
          userId: user.id,
          changes: { rfqId: dto.rfqId, version, items: dto.items.length },
        },
        tx,
      );

      return q;
    });

    this.logger.log(
      `Quotation draft saved: rfq=${dto.rfqId} org=${orgId} v=${version}`,
    );
    return created;
  }

  /** Supplier updates an existing DRAFT quotation in-place. */
  async updateDraft(
    user: AuthenticatedUser,
    id: string,
    dto: UpdateQuotationDto,
  ) {
    assertSupplier(user);
    const orgId = requireOrgId(user);

    const existing = await this.assertExistingDraft(id, orgId);
    const rfq = await this.rfqRepo.findByIdForSupplier(existing.rfqId);
    if (!rfq || !RFQ_QUOTABLE_STATUSES.includes(rfq.status)) {
      raise('RFQ_NOT_FOUND');
    }

    if (dto.items) {
      this.validateQuotedItems(rfq, dto.items);
      this.assertUrgentItemRules(rfq, dto.items);
    }

    const orgCurrency = await this.getOrgCurrency(orgId);

    const updated = await this.quotationRepo.updateDraft(id, {
      notes: dto.notes,
      deliveryDate: toDate(dto.deliveryDate),
      validUntil: toDate(dto.validUntil),
      items: dto.items?.map((i) => ({
        rfqItemId: i.rfqItemId,
        unitPrice: i.unitPrice,
        currency: orgCurrency,
        discountPercent: i.discountPercent,
        freeQuantity:
          (i as unknown as Record<string, unknown>).freeQuantity != null
            ? (i as unknown as Record<string, number>).freeQuantity
            : (i as unknown as Record<string, number>).freeUnits,
        availableQuantity: i.availableQuantity,
        expiryDate: toDate(i.expiryDate),
        promoQuantity: i.promoQuantity,
        manufacturer: i.manufacturer,
        leadTimeDays: i.leadTimeDays,
        moq: i.moq,
        notes: i.notes,
      })),
    });

    await this.auditRepo.record({
      action: AuditAction.UPDATE,
      entity: ENTITY_QUOTATION,
      entityId: id,
      organizationId: orgId,
      userId: user.id,
      changes: { updatedDraft: true },
    });

    return updated;
  }

  // -------------------------------------------------------------------------
  // Revision support
  // -------------------------------------------------------------------------

  /**
   * Supplier creates a new DRAFT (v+1) based on an existing SUBMITTED quotation.
   * The previous version is preserved as-is in the history.
   */
  async revise(user: AuthenticatedUser, id: string) {
    assertSupplier(user);
    const orgId = requireOrgId(user);

    const existing = await this.quotationRepo.findByIdInOrg(id, orgId);
    if (!existing) raise('QUOTATION_NOT_FOUND');
    if (existing.status !== QuotationStatus.SUBMITTED) {
      raise('QUOTATION_NOT_REVISABLE');
    }

    const { rfq } = await this.checkRfqQuotable(existing.rfqId, orgId);
    this.assertUrgentItemRules(
      rfq,
      existing.items.map((item) => ({
        rfqItemId: item.rfqItemId,
        availableQuantity: item.availableQuantity ?? undefined,
        moq: item.moq ?? undefined,
      })),
    );

    if (rfq.type === 'URGENT' && existing.version >= 1 + URGENT_MAX_REVISIONS) {
      raise('QUOTATION_REVISION_LIMIT_REACHED');
    }

    const version =
      (await this.quotationRepo.latestVersionForSupplier(
        existing.rfqId,
        orgId,
      )) + 1;

    const orgCurrency = await this.getOrgCurrency(orgId);

    // Prevent creating a second DRAFT when one already exists for this RFQ+supplier (BUG-041)
    const existingDraft = await this.prisma.quotation.findFirst({
      where: {
        rfqId: existing.rfqId,
        organizationId: orgId,
        status: QuotationStatus.DRAFT,
        deletedAt: null,
      },
      select: { id: true },
    });
    if (existingDraft) {
      const draft = await this.quotationRepo.findByIdInOrg(
        existingDraft.id,
        orgId,
      );
      if (draft) return draft;
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const q = await this.quotationRepo.create(
        {
          rfqId: existing.rfqId,
          organizationId: orgId,
          createdById: user.id,
          version,
          status: QuotationStatus.DRAFT,
          notes: existing.notes ?? undefined,
          deliveryDate: existing.deliveryDate ?? undefined,
          validUntil: existing.validUntil ?? undefined,
          items: existing.items.map((item) => ({
            rfqItemId: item.rfqItemId,
            unitPrice: Number(item.unitPrice),
            currency: orgCurrency,
            discountPercent:
              item.discountPercent != null
                ? Number(item.discountPercent)
                : undefined,
            freeQuantity: item.freeQuantity ?? undefined,
            availableQuantity: item.availableQuantity ?? undefined,
            expiryDate: item.expiryDate ?? undefined,
            promoQuantity: item.promoQuantity ?? undefined,
            manufacturer: item.manufacturer ?? undefined,
            leadTimeDays: item.leadTimeDays ?? undefined,
            moq: item.moq ?? undefined,
            notes: item.notes ?? undefined,
          })),
        },
        tx,
      );

      await this.auditRepo.record(
        {
          action: AuditAction.CREATE,
          entity: ENTITY_QUOTATION,
          entityId: q.id,
          organizationId: orgId,
          userId: user.id,
          changes: {
            revised: true,
            fromVersion: existing.version,
            toVersion: version,
          },
        },
        tx,
      );

      return q;
    });

    this.logger.log(
      `Quotation revised: rfq=${existing.rfqId} org=${orgId} from=v${existing.version} to=v${version}`,
    );
    return created;
  }

  // -------------------------------------------------------------------------
  // Workflow transitions
  // -------------------------------------------------------------------------

  /** Supplier sends a DRAFT → SUBMITTED. One-time. */
  async send(user: AuthenticatedUser, id: string) {
    assertSupplier(user);
    const orgId = requireOrgId(user);

    const existing = await this.quotationRepo.findByIdInOrg(id, orgId);
    if (!existing) raise('QUOTATION_NOT_FOUND');
    assertTransition(existing.status, QuotationStatus.SUBMITTED);

    const { rfq, invitation } = await this.checkRfqQuotable(
      existing.rfqId,
      orgId,
    );
    this.assertUrgentItemRules(
      rfq,
      existing.items.map((item) => ({
        rfqItemId: item.rfqItemId,
        availableQuantity: item.availableQuantity ?? undefined,
        moq: item.moq ?? undefined,
      })),
    );

    // No-change guard: for revisions, reject if nothing changed from the previous version
    if (existing.version > 1) {
      const previousVersions =
        await this.quotationRepo.findVersionsForRfqBySupplier(
          existing.rfqId,
          existing.organizationId,
          existing.externalSupplierId,
        );
      const previous = previousVersions.find(
        (v) => v.version === existing.version - 1,
      );
      if (previous) {
        const diffs = this.computeVersionDiff(previous, existing);
        if (diffs.length === 0) raise('QUOTATION_NO_CHANGES');
      }
    }

    const result = await this.prisma.$transaction(async (tx) => {
      // For revisions, mark the previous submitted version as superseded only now that the new version is actually submitted (BUG-042)
      if (existing.version > 1) {
        const prev = await this.prisma.quotation.findFirst({
          where: {
            rfqId: existing.rfqId,
            organizationId: existing.organizationId,
            externalSupplierId: existing.externalSupplierId,
            version: existing.version - 1,
            deletedAt: null,
          },
          select: { id: true, isLatestVersion: true },
        });
        if (prev?.isLatestVersion) {
          await this.quotationRepo.markSuperseded(prev.id, tx);
        }
        // Ensure the newly submitted version is marked as latest
        await tx.quotation.update({
          where: { id },
          data: { isLatestVersion: true },
        });
      }

      const q = await this.quotationRepo.setStatus(
        id,
        QuotationStatus.SUBMITTED,
        { submittedAt: new Date() },
        tx,
      );

      await this.invitationRepo.markSubmitted(invitation.id, tx);

      // BUG-030: auto-advance RFQ SENT -> IN_REVIEW on first response so pharmacist sees status update
      if (rfq.status === RfqStatus.SENT) {
        await tx.rfq.update({
          where: { id: rfq.id },
          data: { status: RfqStatus.IN_REVIEW },
        });
      }

      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_QUOTATION,
          entityId: id,
          organizationId: orgId,
          userId: user.id,
          changes: { status: 'SUBMITTED', from: 'DRAFT' },
        },
        tx,
      );

      return q;
    });

    this.logger.log(
      `Quotation sent: rfq=${existing.rfqId} org=${orgId} q=${id}`,
    );
    const notifData: NotificationEmailData = {
      rfqId: existing.rfqId,
      rfqNumber: rfq.rfqNumber,
      rfqTitle: rfq.title,
      rfqType: rfq.type,
      quotationId: id,
      actorOrgName: user.organization?.name,
      actorOrgId: user.organizationId ?? undefined,
      actorOrgLogo: user.organization?.logoUrl ?? null,
    };
    if (existing.version > 1) {
      await this.notifications.notifyQuotationUpdated(
        rfq.organizationId,
        notifData,
      );
    } else {
      await this.notifications.notifyQuotationReceived(
        rfq.organizationId,
        notifData,
      );
    }

    await this.comparisonRebuild.rebuildForItems(
      existing.rfqId,
      rfq.organizationId,
      existing.items.map((i) => i.rfqItemId),
    );

    const isRevise = existing.version > 1;
    await this.activities.record({
      category: ActivityCategory.QUOTATION,
      action: isRevise ? ActivityAction.REVISED : ActivityAction.SUBMITTED,
      title: `Quotation ${isRevise ? 'revised' : 'submitted'}: ${rfq.rfqNumber}`,
      message: `${user.organization?.name ?? user.email} ${isRevise ? 'revised' : 'submitted'} a quotation for ${rfq.rfqNumber}`,
      organizationId: rfq.organizationId,
      actor: user,
      data: {
        rfqId: existing.rfqId,
        rfqNumber: rfq.rfqNumber,
        quotationId: id,
        version: existing.version,
      },
      entityType: 'quotation',
      entityId: id,
    });

    return result;
  }

  /** Pharmacy moves SUBMITTED → IN_REVIEW. */
  async startReview(user: AuthenticatedUser, id: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const q = await this.quotationRepo.findById(id);
    if (!q || q.rfq.organizationId !== orgId) raise('QUOTATION_NOT_FOUND');
    if (q.status !== QuotationStatus.SUBMITTED) {
      raise('QUOTATION_NOT_SUBMITTED');
    }

    assertTransition(q.status, QuotationStatus.IN_REVIEW);

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await this.quotationRepo.setStatus(
        id,
        QuotationStatus.IN_REVIEW,
        { reviewedAt: new Date() },
        tx,
      );

      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_QUOTATION,
          entityId: id,
          organizationId: orgId,
          userId: user.id,
          changes: { status: 'IN_REVIEW', from: 'SUBMITTED' },
        },
        tx,
      );

      return updated;
    });

    this.logger.log(`Quotation in review: q=${id} org=${orgId}`);
    return result;
  }

  /** Pharmacy approves IN_REVIEW → APPROVED. */
  async approve(user: AuthenticatedUser, id: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const q = await this.quotationRepo.findById(id);
    if (!q || q.rfq.organizationId !== orgId) raise('QUOTATION_NOT_FOUND');
    assertTransition(q.status, QuotationStatus.APPROVED);

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await this.quotationRepo.setStatus(
        id,
        QuotationStatus.APPROVED,
        { approvedAt: new Date() },
        tx,
      );

      await this.auditRepo.record(
        {
          action: AuditAction.APPROVE,
          entity: ENTITY_QUOTATION,
          entityId: id,
          organizationId: orgId,
          userId: user.id,
          changes: { status: 'APPROVED', from: 'IN_REVIEW' },
        },
        tx,
      );

      return updated;
    });

    this.logger.log(`Quotation approved: q=${id} org=${orgId}`);
    return result;
  }

  /** Pharmacy rejects IN_REVIEW → REJECTED. */
  async reject(user: AuthenticatedUser, id: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const q = await this.quotationRepo.findById(id);
    if (!q || q.rfq.organizationId !== orgId) raise('QUOTATION_NOT_FOUND');
    assertTransition(q.status, QuotationStatus.REJECTED);

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await this.quotationRepo.setStatus(
        id,
        QuotationStatus.REJECTED,
        { rejectedAt: new Date() },
        tx,
      );

      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_QUOTATION,
          entityId: id,
          organizationId: orgId,
          userId: user.id,
          changes: { status: 'REJECTED', from: 'IN_REVIEW' },
        },
        tx,
      );

      return updated;
    });

    this.logger.log(`Quotation rejected: q=${id} org=${orgId}`);
    return result;
  }

  /** Either party cancels a quotation. */
  async cancel(user: AuthenticatedUser, id: string) {
    const orgId = requireOrgId(user);
    const isSupplier = user.organization?.type === 'SUPPLIER';

    const q = isSupplier
      ? await this.quotationRepo.findByIdInOrg(id, orgId)
      : await this.quotationRepo.findById(id);

    if (!q) raise('QUOTATION_NOT_FOUND');

    if (!isSupplier) {
      assertPharmacy(user);
      if (
        'rfq' in q &&
        (q as { rfq: { organizationId: string } }).rfq.organizationId !== orgId
      ) {
        raise('QUOTATION_NOT_FOUND');
      }
    }

    assertTransition(q.status, QuotationStatus.CANCELLED);

    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await this.quotationRepo.setStatus(
        id,
        QuotationStatus.CANCELLED,
        { cancelledAt: new Date() },
        tx,
      );

      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_QUOTATION,
          entityId: id,
          organizationId: orgId,
          userId: user.id,
          changes: { status: 'CANCELLED', from: q.status },
        },
        tx,
      );

      return updated;
    });

    this.logger.log(`Quotation cancelled: q=${id} org=${orgId}`);
    return result;
  }

  // -------------------------------------------------------------------------
  // Shared: get / list own
  // -------------------------------------------------------------------------

  async getById(user: AuthenticatedUser, id: string) {
    const orgId = requireOrgId(user);

    if (user.organization?.type === 'SUPPLIER') {
      const q = await this.quotationRepo.findByIdInOrg(id, orgId);
      if (!q) raise('QUOTATION_NOT_FOUND');
      return serializeQuotation(q);
    }

    assertPharmacy(user);
    const q = await this.quotationRepo.findById(id);
    if (!q || q.rfq.organizationId !== orgId) raise('QUOTATION_NOT_FOUND');
    return serializeQuotation(q);
  }

  async listOwn(user: AuthenticatedUser, query: ListQuotationQueryDto) {
    const orgId = requireOrgId(user);

    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_SORT,
    );

    let rows: unknown[];
    let total: number;

    if (user.organization?.type === 'SUPPLIER') {
      [rows, total] = await this.quotationRepo.findOrgQuotationsPage(
        orgId,
        {
          status: query.status,
          search: query.search,
          dateFrom: query.dateFrom,
          dateTo: query.dateTo,
          dateField: query.dateField,
        },
        { orderBy, skip, take },
      );
    } else {
      assertPharmacy(user);
      [rows, total] = await this.quotationRepo.findByRfqOrgPage(
        orgId,
        {
          status: query.status,
          search: query.search,
          dateFrom: query.dateFrom,
          dateTo: query.dateTo,
          dateField: query.dateField,
        },
        { orderBy, skip, take },
      );
    }

    return toPaginatedResult(rows, total, page, limit);
  }

  async listForRfq(
    user: AuthenticatedUser,
    rfqId: string,
    query: ListQuotationQueryDto,
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_SORT,
    );

    const [rows, total] = await this.quotationRepo.findForRfqPage(
      rfqId,
      { search: query.search },
      {
        orderBy,
        skip,
        take,
      },
    );

    return toPaginatedResult(
      rows.map((q) =>
        serializeQuotation(q as Parameters<typeof serializeQuotation>[0]),
      ),
      total,
      page,
      limit,
    );
  }

  /**
   * Compute a human-readable diff between two quotation versions.
   * Compares items by rfqItemId and returns changes grouped by item.
   */
  private computeVersionDiff(
    older: {
      deliveryDate?: Date | string | null;
      validUntil?: Date | string | null;
      notes?: string | null;
      items: {
        rfqItemId: string;
        unitPrice: number | { toNumber(): number };
        discountPercent?: number | null | { toNumber(): number };
        leadTimeDays?: number | null;
        manufacturer?: string | null;
        expiryDate?: Date | null;
        promoQuantity?: number | null;
        freeQuantity?: number | null;
      }[];
    },
    newer: {
      deliveryDate?: Date | string | null;
      validUntil?: Date | string | null;
      notes?: string | null;
      items: {
        rfqItemId: string;
        unitPrice: number | { toNumber(): number };
        discountPercent?: number | null | { toNumber(): number };
        leadTimeDays?: number | null;
        manufacturer?: string | null;
        expiryDate?: Date | null;
        promoQuantity?: number | null;
        freeQuantity?: number | null;
      }[];
    },
  ): { itemId: string; field: string; from: string; to: string }[] {
    const diffs: { itemId: string; field: string; from: string; to: string }[] =
      [];

    const toNum = (
      v: number | { toNumber(): number } | null | undefined,
    ): number => (v == null ? 0 : typeof v === 'number' ? v : v.toNumber());

    const fmtDate = (d: Date | string | null | undefined): string =>
      d == null ? '\u2014' : new Date(d).toLocaleDateString('en-CA');

    const toStr = (v: unknown): string =>
      // eslint-disable-next-line @typescript-eslint/no-base-to-string
      v == null ? '\u2014' : typeof v === 'string' ? v : String(v);

    // --- Header-level diffs ---
    const olderDate = older.deliveryDate ?? null;
    const newerDate = newer.deliveryDate ?? null;
    if (fmtDate(newerDate) !== fmtDate(olderDate)) {
      diffs.push({
        itemId: '',
        field: 'Delivery date',
        from: fmtDate(olderDate),
        to: fmtDate(newerDate),
      });
    }
    const olderValid = older.validUntil ?? null;
    const newerValid = newer.validUntil ?? null;
    if (fmtDate(newerValid) !== fmtDate(olderValid)) {
      diffs.push({
        itemId: '',
        field: 'Valid until',
        from: fmtDate(olderValid),
        to: fmtDate(newerValid),
      });
    }
    if (toStr(newer.notes) !== toStr(older.notes)) {
      diffs.push({
        itemId: '',
        field: 'Notes',
        from: toStr(older.notes),
        to: toStr(newer.notes),
      });
    }

    // --- Item-level diffs ---
    const olderMap = new Map(older.items.map((i) => [i.rfqItemId, i]));
    const newerMap = new Map(newer.items.map((i) => [i.rfqItemId, i]));

    // Check for items in newer that differ from older
    for (const [rfqItemId, newItem] of newerMap) {
      const oldItem = olderMap.get(rfqItemId);
      if (!oldItem) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Item',
          from: '(not quoted)',
          to: 'Added',
        });
        continue;
      }

      if (toNum(newItem.unitPrice) !== toNum(oldItem.unitPrice)) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Unit price',
          from: String(toNum(oldItem.unitPrice)),
          to: String(toNum(newItem.unitPrice)),
        });
      }
      if (toNum(newItem.discountPercent) !== toNum(oldItem.discountPercent)) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Discount',
          from:
            toNum(oldItem.discountPercent) != null
              ? `${toNum(oldItem.discountPercent)}%`
              : '0%',
          to:
            toNum(newItem.discountPercent) != null
              ? `${toNum(newItem.discountPercent)}%`
              : '0%',
        });
      }
      if ((newItem.leadTimeDays ?? null) !== (oldItem.leadTimeDays ?? null)) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Lead time',
          from:
            oldItem.leadTimeDays != null
              ? `${oldItem.leadTimeDays} days`
              : '\u2014',
          to:
            newItem.leadTimeDays != null
              ? `${newItem.leadTimeDays} days`
              : '\u2014',
        });
      }
      if ((newItem.manufacturer ?? null) !== (oldItem.manufacturer ?? null)) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Manufacturer',
          from: oldItem.manufacturer ?? '\u2014',
          to: newItem.manufacturer ?? '\u2014',
        });
      }
      if (
        fmtDate(newItem.expiryDate ?? null) !==
        fmtDate(oldItem.expiryDate ?? null)
      ) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Expiry date',
          from: fmtDate(oldItem.expiryDate ?? null),
          to: fmtDate(newItem.expiryDate ?? null),
        });
      }
      if ((newItem.promoQuantity ?? null) !== (oldItem.promoQuantity ?? null)) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Promo quantity',
          from:
            oldItem.promoQuantity != null
              ? String(oldItem.promoQuantity)
              : '\u2014',
          to:
            newItem.promoQuantity != null
              ? String(newItem.promoQuantity)
              : '\u2014',
        });
      }
      if ((newItem.freeQuantity ?? null) !== (oldItem.freeQuantity ?? null)) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Free quantity',
          from:
            oldItem.freeQuantity != null
              ? String(oldItem.freeQuantity)
              : '\u2014',
          to:
            newItem.freeQuantity != null
              ? String(newItem.freeQuantity)
              : '\u2014',
        });
      }
    }

    // Items removed in newer version
    for (const [rfqItemId] of olderMap) {
      if (!newerMap.has(rfqItemId)) {
        diffs.push({
          itemId: rfqItemId,
          field: 'Item',
          from: 'Present',
          to: 'Removed',
        });
      }
    }

    return diffs;
  }

  /**
   * Version history for a specific quotation — returns all submitted versions
   * for the same supplier + RFQ combination. Works for both pharmacy and supplier.
   */
  async getQuotationHistory(user: AuthenticatedUser, quotationId: string) {
    const orgId = requireOrgId(user);

    const q = await this.quotationRepo.findById(quotationId);
    if (!q) raise('QUOTATION_NOT_FOUND');

    const isSupplier = user.organization?.type === 'SUPPLIER';
    if (isSupplier) {
      // Supplier must own this quotation
      if (q.organizationId !== orgId) raise('QUOTATION_NOT_FOUND');
    } else {
      // Pharmacy must own the parent RFQ
      if (q.rfq.organizationId !== orgId) raise('QUOTATION_NOT_FOUND');
    }

    const versions = await this.quotationRepo.findVersionsForRfqBySupplier(
      q.rfqId,
      q.organizationId,
      q.externalSupplierId,
    );

    const history = await Promise.all(
      versions.map(async (v) => ({
        ...v,
        auditLog: await this.auditRepo.findByEntity(
          ENTITY_QUOTATION,
          v.id,
          orgId,
        ),
      })),
    );

    // Sort newest-first
    history.sort((a, b) => b.version - a.version);

    const versionsWithDiffs = history.map((qv, idx) => {
      const olderVersion = idx < history.length - 1 ? history[idx + 1] : null;
      const changes = olderVersion
        ? this.computeVersionDiff(olderVersion, qv)
        : [];
      return { ...serializeQuotation(qv), changes };
    });

    return {
      supplierId: q.organizationId ?? q.externalSupplierId ?? 'unknown',
      supplierName:
        versionsWithDiffs[0]?.organization?.name ??
        versionsWithDiffs[0]?.externalSupplier?.name ??
        'Unknown',
      versions: versionsWithDiffs,
    };
  }

  /** Full version history for an RFQ with audit trail — the activity log view. */
  async listHistoryForRfq(user: AuthenticatedUser, rfqId: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const versions = await this.quotationRepo.findAllVersionsForRfq(rfqId);

    // Attach audit trail per quotation
    const history = await Promise.all(
      versions.map(async (q) => ({
        ...q,
        auditLog: await this.auditRepo.findByEntity(
          ENTITY_QUOTATION,
          q.id,
          orgId,
        ),
      })),
    );

    // Group by supplier, ordered newest-first
    const grouped = new Map<string, typeof history>();
    for (const q of history) {
      const key = q.organizationId ?? q.externalSupplierId ?? 'unknown';
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(q);
    }

    return Array.from(grouped.entries()).map(([supplierId, entries]) => {
      // Sort versions newest-first
      entries.sort((a, b) => b.version - a.version);

      // Compute diffs: for each version (except the newest), compare with the next (older) version
      const versionsWithDiffs = entries.map((qv, idx) => {
        // The "previous" version chronologically is the next in the sorted array (since sorted newest-first)
        const olderVersion = idx < entries.length - 1 ? entries[idx + 1] : null;
        const changes = olderVersion
          ? this.computeVersionDiff(olderVersion, qv)
          : [];

        return {
          ...serializeQuotation(qv),
          changes,
        };
      });

      return {
        supplierId,
        supplierName:
          entries[0]?.organization?.name ??
          entries[0]?.externalSupplier?.name ??
          'Unknown',
        versions: versionsWithDiffs,
      };
    });
  }
}
