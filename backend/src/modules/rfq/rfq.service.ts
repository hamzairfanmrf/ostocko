import { Injectable, Logger } from '@nestjs/common';
import { ActivityAction, ActivityCategory, AuditAction, RfqStatus } from '@db';
import { ConfigService } from '@nestjs/config';
import { raise } from '@/common/errors/app-errors';
import { isUniqueViolation } from '@/common/errors/prisma-errors';
import { PrismaService } from '@/prisma/prisma.service';
import {
  RfqRepository,
  SupplierInvitationRepository,
  OrganizationRepository,
  AuditLogRepository,
  AwardAllocationRepository,
} from '@/repositories';
import type { Tx } from '@/repositories';
import { buildPaginationParams } from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import {
  requireOrgId,
  assertPharmacy,
  assertSupplier,
} from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { SubscriptionRequirementService } from '@/common/services/subscription-requirement.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import { BillingPaywallService } from '@/modules/billing/billing-paywall.service';
import { FEATURE_KEYS } from '@/modules/billing/billing.constants';
import { assertTransition } from './rfq-status.machine';
import type { CreateRfqDto } from './dto/create-rfq.dto';
import type { UpdateRfqDto } from './dto/update-rfq.dto';
import type { UpdateRfqMetaDto } from './dto/update-rfq-meta.dto';
import type { SendRfqDto } from './dto/send-rfq.dto';
import type { ListRfqQueryDto } from './dto/list-rfq-query.dto';
import type { CloseRfqDto } from './dto/close-rfq.dto';
import type { UpdateCatalogMappingsDto } from './dto/update-catalog-mappings.dto';
import type { AddSuppliersDto } from './dto/add-suppliers.dto';

const ALLOWED_SORT = new Set([
  'createdAt',
  'updatedAt',
  'deadline',
  'rfqNumber',
]);

/** Max revision rounds allowed on an urgent RFQ (initial submission + N revisions). */
const URGENT_MAX_REVISIONS = 2;

const ITEM_ALLOWED_SORT = new Set([
  'createdAt',
  'updatedAt',
  'productName',
  'quantity',
]);

const SUPPLIER_ALLOWED_SORT = new Set([
  'name',
  'status',
  'type',
  'email',
  'mappedCount',
  'createdAt',
]);

const ENTITY_RFQ = 'Rfq';
const ENTITY_INVITATION = 'SupplierInvitation';

// RFQ statuses a supplier is allowed to see / act on (drafts and terminal
// states are never visible to suppliers).
const SUPPLIER_VISIBLE_STATUSES: RfqStatus[] = [
  RfqStatus.SENT,
  RfqStatus.IN_REVIEW,
];

// The rfqNumber is derived from a per-org count; concurrent creates can collide
// on the unique (organizationId, rfqNumber) index. Retry a few times so the
// loser of a race gets the next number instead of a raw 500.
const RFQ_NUMBER_MAX_RETRIES = 5;

function toDate(value?: string): Date | undefined {
  return value ? new Date(value) : undefined;
}

@Injectable()
export class RfqService {
  private readonly logger = new Logger(RfqService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rfqRepo: RfqRepository,
    private readonly invitationRepo: SupplierInvitationRepository,
    private readonly orgRepo: OrganizationRepository,
    private readonly auditRepo: AuditLogRepository,
    private readonly awardRepo: AwardAllocationRepository,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
    private readonly config: ConfigService,
    private readonly requirements: SubscriptionRequirementService,
    private readonly paywall: BillingPaywallService,
  ) {}

  /**
   * Split supplier IDs into platform org IDs and external supplier IDs.
   * External suppliers live in the external_suppliers table (not Organization),
   * so they must be validated separately from platform suppliers.
   */
  private async splitSupplierIds(
    ids: string[],
    tx?: Tx,
  ): Promise<{ platformIds: string[]; externalIds: string[] }> {
    if (ids.length === 0) return { platformIds: [], externalIds: [] };
    const db = tx ?? this.prisma;
    const external = await db.externalSupplier.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: { id: true },
    });
    const externalSet = new Set(external.map((r) => r.id));
    return {
      platformIds: ids.filter((id) => !externalSet.has(id)),
      externalIds: ids.filter((id) => externalSet.has(id)),
    };
  }

  /**
   * Catalog products referenced in supplier mappings must come from the
   * caller's own catalog imports — never another pharmacy's.
   */
  private async assertCatalogProductsOwned(
    orgId: string,
    catalogProductIds: string[],
  ): Promise<void> {
    const ids = [...new Set(catalogProductIds.filter(Boolean))];
    if (ids.length === 0) return;
    const owned = await this.prisma.catalogProduct.count({
      where: { id: { in: ids }, catalog: { pharmacyId: orgId } },
    });
    if (owned !== ids.length) raise('CATALOG_PRODUCT_NOT_FOUND');
  }

  // -------------------------------------------------------------------------
  // Pharmacy: create / read / update
  // -------------------------------------------------------------------------

  /**
   * Create an RFQ. The pharmacy explicitly chooses to save a DRAFT (default) or
   * SEND it. A draft may carry selected suppliers to be sent later.
   */
  async create(user: AuthenticatedUser, dto: CreateRfqDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    await this.requirements.assertCanWrite(orgId);

    // Check feature entitlement based on RFQ type
    const isUrgent = dto.type === 'URGENT';
    const featureKey = isUrgent ? FEATURE_KEYS.URGENT_ORDER : FEATURE_KEYS.RFQ;
    await this.paywall.assertFeatureAllowed(orgId, featureKey);

    if (dto.items.length === 0) raise('RFQ_NO_ITEMS');

    const platformIds = dto.supplierIds ? [...new Set(dto.supplierIds)] : [];
    const externalIds = dto.externalSupplierIds
      ? [...new Set(dto.externalSupplierIds)]
      : [];
    const allSupplierIds = [...platformIds, ...externalIds];
    const sendNow = dto.status === 'SENT';

    // Validate platform suppliers are ACTIVE
    if (platformIds.length > 0) {
      const valid = await this.orgRepo.findActiveSupplierIds(platformIds);
      if (valid.length !== platformIds.length) raise('INVALID_SUPPLIER');
    }

    // Validate external suppliers exist
    if (externalIds.length > 0) {
      const valid = await this.prisma.externalSupplier.findMany({
        where: { id: { in: externalIds }, pharmacyId: orgId, deletedAt: null },
        select: { id: true },
      });
      if (valid.length !== externalIds.length) raise('INVALID_SUPPLIER');
    }

    await this.assertCatalogProductsOwned(
      orgId,
      (dto.supplierMappings ?? []).flatMap((m) =>
        m.mappedItems.map((i) => i.catalogProductId),
      ),
    );

    if (sendNow && allSupplierIds.length === 0) raise('RFQ_NO_SUPPLIERS');

    const externalInvitationIds: string[] = [];
    const year = new Date().getFullYear();

    const rfq = await this.createWithRfqNumber(
      orgId,
      year,
      async (rfqNumber, tx) => {
        const created = await this.rfqRepo.create(
          {
            rfqNumber,
            title: dto.title,
            description: dto.description,
            deadline: toDate(dto.deadline),
            requiredDeliveryDate: toDate(dto.requiredDeliveryDate),
            organizationId: orgId,
            createdById: user.id,
            targetSuppliers: allSupplierIds,
            type: dto.type,
            maxQuotations: dto.maxQuotations,
            items: dto.items,
          },
          tx,
        );

        await this.auditRepo.record(
          {
            action: AuditAction.CREATE,
            entity: ENTITY_RFQ,
            entityId: created.id,
            organizationId: orgId,
            userId: user.id,
            changes: {
              rfqNumber,
              title: dto.title,
              items: dto.items.length,
              savedSuppliers: allSupplierIds.length,
            },
          },
          tx,
        );

        // Create external supplier invitations from catalog-mapped suppliers
        for (const extId of externalIds) {
          const inv = await tx.externalSupplierInvitation.create({
            data: {
              rfqId: created.id,
              externalSupplierId: extId,
              status: 'INVITED',
              token: crypto.randomUUID(),
              invitedAt: new Date(),
            },
            select: { id: true },
          });
          externalInvitationIds.push(inv.id);
        }

        // Persist catalog mapping items for external suppliers
        if (dto.supplierMappings && created.items) {
          for (const mapping of dto.supplierMappings) {
            const invitation = await tx.externalSupplierInvitation.findFirst({
              where: {
                rfqId: created.id,
                externalSupplierId: mapping.externalSupplierId,
              },
              select: { id: true },
            });
            if (!invitation) continue;

            for (const m of mapping.mappedItems) {
              const rfqItem = created.items[m.itemIndex];
              if (!rfqItem) continue;

              await tx.rfqCatalogMappingItem.create({
                data: {
                  externalInvitationId: invitation.id,
                  rfqItemId: rfqItem.id,
                  catalogProductId: m.catalogProductId,
                  productName: m.productName,
                  unitPrice: m.unitPrice,
                  discountPercent: m.discountPercent ?? null,
                  quantity: m.quantity ?? null,
                  promoQuantity: m.promoQuantity ?? null,
                  freeQuantity: m.freeQuantity ?? null,
                  manufacturer: m.manufacturer ?? null,
                },
              });
            }
          }
        }

        if (!sendNow) return created;
        return this.materializeSend(
          orgId,
          user.id,
          created.id,
          platformIds,
          tx,
        );
      },
    );

    this.logger.log(
      `RFQ created: ${rfq.rfqNumber} status=${rfq.status} org=${orgId}`,
    );

    // Send notifications if RFQ was sent immediately
    if (sendNow && allSupplierIds.length > 0) {
      const inviteData = {
        rfqId: rfq.id,
        rfqNumber: rfq.rfqNumber,
        rfqTitle: rfq.title,
        rfqType: rfq.type,
        actorOrgName: user.organization?.name,
        actorOrgId: user.organizationId ?? undefined,
        actorOrgLogo: user.organization?.logoUrl ?? null,
        deadline: rfq.deadline?.toISOString() ?? null,
      };
      await Promise.all([
        ...platformIds.map((supplierOrgId) =>
          this.notifications.notifyRfqInvitation(supplierOrgId, inviteData),
        ),
        ...externalInvitationIds.map((invId) =>
          this.notifications.notifyExternalSupplierRfqInvitation(
            invId,
            inviteData,
          ),
        ),
      ]);
    }

    await this.activities.record({
      category: ActivityCategory.RFQ,
      action: sendNow ? ActivityAction.SENT : ActivityAction.CREATED,
      title: `${sendNow ? 'RFQ sent' : 'RFQ created'}: ${rfq.rfqNumber}`,
      message: sendNow
        ? `Sent ${rfq.rfqNumber} to ${allSupplierIds.length} supplier(s)`
        : `${rfq.rfqNumber} saved as draft`,
      organizationId: orgId,
      actor: user,
      data: { rfqId: rfq.id, rfqNumber: rfq.rfqNumber },
      entityType: 'rfq',
      entityId: rfq.id,
    });

    return rfq;
  }

  /**
   * Run `work` inside a transaction with a freshly derived rfqNumber, retrying
   * on a unique-constraint collision so concurrent creates don't 500.
   */
  private async createWithRfqNumber<T>(
    orgId: string,
    year: number,
    work: (rfqNumber: string, tx: Tx) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const count = await this.rfqRepo.countForOrgInYear(orgId, year, tx);
          const rfqNumber = `RFQ-${year}-${String(count + 1).padStart(5, '0')}`;
          return work(rfqNumber, tx);
        });
      } catch (err) {
        if (isUniqueViolation(err) && attempt < RFQ_NUMBER_MAX_RETRIES - 1) {
          this.logger.warn(
            `rfqNumber collision for org=${orgId}, retrying (${attempt + 1})`,
          );
          continue;
        }
        throw err;
      }
    }
  }

  async listOwn(user: AuthenticatedUser, query: ListRfqQueryDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_SORT,
    );

    const restricted = await this.requirements.isRestricted(orgId);

    // When no type filter is supplied the regular list always defaults to
    // STANDARD so that urgent requests are only visible on their own page.
    const effectiveType = query.type ?? 'STANDARD';

    const [rows, total] = await this.rfqRepo.findOrgRfqsPage(
      orgId,
      {
        status: query.status,
        type: effectiveType,
        search: query.search,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: query.dateField,
      },
      { orderBy, skip: restricted ? 0 : skip, take },
    );

    const entitlement = await this.paywall.getListEntitlement(
      orgId,
      FEATURE_KEYS.RFQ,
      total,
      take,
    );

    // Restricted orgs only get the first page of data, but the REAL total is
    // returned so the UI can show pagination and present an upgrade prompt
    // when the user tries to move past page one.
    if (restricted) {
      return toPaginatedResult(rows, total, 1, limit, entitlement);
    }

    return toPaginatedResult(rows, total, page, limit, entitlement);
  }

  /**
   * Get a single RFQ. Pharmacies see their own RFQs in full. Suppliers see RFQs
   * they were invited to (and the access marks the invitation VIEWED).
   *
   * Pharmacy responses are enriched with a `paywall` block that carries real
   * teaser counts (quotations, exact matches, full-coverage suppliers) so the
   * UI can show an "unlock" prompt on the quotation/comparison surfaces.
   */
  async getById(user: AuthenticatedUser, id: string) {
    const orgId = requireOrgId(user);

    if (user.organization?.type === 'SUPPLIER') {
      return this.getAsSupplier(orgId, id);
    }

    assertPharmacy(user);
    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const [quotationPaywall, comparisonPaywall] = await Promise.all([
      this.paywall.getContext(orgId, FEATURE_KEYS.QUOTATION, 'detail', id),
      this.paywall.getContext(
        orgId,
        FEATURE_KEYS.QUOTATION_COMPARISON,
        'detail',
        id,
      ),
    ]);

    const paywall = {
      quotation: quotationPaywall,
      comparison: comparisonPaywall,
    };

    return { ...rfq, paywall };
  }

  async updateDraft(user: AuthenticatedUser, id: string, dto: UpdateRfqDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');
    if (rfq.status !== RfqStatus.DRAFT) raise('RFQ_NOT_EDITABLE');

    const platformIds = dto.supplierIds
      ? [...new Set(dto.supplierIds)]
      : undefined;
    const externalIds = dto.externalSupplierIds
      ? [...new Set(dto.externalSupplierIds)]
      : undefined;

    // Combine supplier IDs for storage in targetSuppliers
    const allSupplierIds =
      platformIds && externalIds
        ? [...platformIds, ...externalIds]
        : platformIds || externalIds;

    // Validate platform suppliers
    if (platformIds && platformIds.length > 0) {
      const valid = await this.orgRepo.findActiveSupplierIds(platformIds);
      if (valid.length !== platformIds.length) raise('INVALID_SUPPLIER');
    }

    // Validate external suppliers
    if (externalIds && externalIds.length > 0) {
      const valid = await this.prisma.externalSupplier.findMany({
        where: { id: { in: externalIds }, pharmacyId: orgId, deletedAt: null },
        select: { id: true },
      });
      if (valid.length !== externalIds.length) raise('INVALID_SUPPLIER');
    }

    return this.prisma
      .$transaction(async (tx) => {
        const result = await this.rfqRepo.updateDraft(
          id,
          {
            title: dto.title,
            description: dto.description,
            deadline:
              dto.deadline !== undefined
                ? (toDate(dto.deadline) ?? null)
                : undefined,
            requiredDeliveryDate:
              dto.requiredDeliveryDate !== undefined
                ? (toDate(dto.requiredDeliveryDate) ?? null)
                : undefined,
            targetSuppliers: allSupplierIds,
            items: dto.items,
          },
          tx,
        );

        await this.auditRepo.record(
          {
            action: AuditAction.UPDATE,
            entity: ENTITY_RFQ,
            entityId: id,
            organizationId: orgId,
            userId: user.id,
            changes: { fields: Object.keys(dto) },
          },
          tx,
        );

        return result;
      })
      .then((result) => {
        void this.activities.record({
          category: ActivityCategory.RFQ,
          action: ActivityAction.UPDATED,
          title: `RFQ updated: ${result.rfqNumber}`,
          message: `Updated fields: ${Object.keys(dto).join(', ') || 'details'}`,
          organizationId: orgId,
          actor: user,
          data: { rfqId: id, rfqNumber: result.rfqNumber },
          entityType: 'rfq',
          entityId: id,
        });
        return result;
      });
  }

  // -------------------------------------------------------------------------
  // Pharmacy: lifecycle transitions
  // -------------------------------------------------------------------------

  /**
   * Update lightweight meta fields (title, description, dates, maxQuotations)
   * on any non-terminal, non-cancelled RFQ.
   * Unlike updateDraft, this works on SENT and IN_REVIEW too — it never
   * touches items or suppliers.
   */
  async updateMeta(user: AuthenticatedUser, id: string, dto: UpdateRfqMetaDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const editableStatuses = new Set<RfqStatus>([
      RfqStatus.DRAFT,
      RfqStatus.SENT,
      RfqStatus.IN_REVIEW,
    ]);
    if (!editableStatuses.has(rfq.status)) raise('RFQ_NOT_EDITABLE');

    await this.prisma.rfq.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && {
          description: dto.description ?? null,
        }),
        ...(dto.deadline !== undefined && {
          deadline: dto.deadline ? new Date(dto.deadline) : null,
        }),
        ...(dto.requiredDeliveryDate !== undefined && {
          requiredDeliveryDate: dto.requiredDeliveryDate
            ? new Date(dto.requiredDeliveryDate)
            : null,
        }),
        ...(dto.maxQuotations !== undefined && {
          maxQuotations: dto.maxQuotations,
        }),
      },
    });

    await this.auditRepo.record({
      action: AuditAction.UPDATE,
      entity: 'Rfq',
      entityId: id,
      organizationId: orgId,
      userId: user.id,
      changes: { fields: Object.keys(dto) },
    });

    return this.rfqRepo.findByIdInOrg(id, orgId);
  }

  /** Explicitly send a draft RFQ to its (or newly supplied) suppliers. */
  async send(user: AuthenticatedUser, id: string, dto: SendRfqDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');
    if (rfq.items.length === 0) raise('RFQ_NO_ITEMS');
    assertTransition(rfq.status, RfqStatus.SENT);

    // Suppliers from the request override the draft's saved selection.
    const saved = Array.isArray(rfq.targetSuppliers)
      ? (rfq.targetSuppliers as string[])
      : [];

    // Extract platform and external IDs from saved suppliers
    const { platformIds: savedPlatformIds, externalIds: savedExternalIds } =
      await this.splitSupplierIds(saved);

    const platformIds = dto.supplierIds
      ? [...new Set(dto.supplierIds)]
      : savedPlatformIds;
    const externalIds = dto.externalSupplierIds
      ? [...new Set(dto.externalSupplierIds)]
      : savedExternalIds;
    const allSupplierIds = [...platformIds, ...externalIds];

    if (allSupplierIds.length === 0) raise('RFQ_NO_SUPPLIERS');

    // Validate platform suppliers
    if (platformIds.length > 0) {
      const valid = await this.orgRepo.findActiveSupplierIds(platformIds);
      if (valid.length !== platformIds.length) raise('INVALID_SUPPLIER');
    }

    // Validate external suppliers
    if (externalIds.length > 0) {
      const valid = await this.prisma.externalSupplier.findMany({
        where: { id: { in: externalIds }, pharmacyId: orgId, deletedAt: null },
        select: { id: true },
      });
      if (valid.length !== externalIds.length) raise('INVALID_SUPPLIER');
    }

    await this.assertCatalogProductsOwned(
      orgId,
      (dto.supplierMappings ?? []).flatMap((m) =>
        m.mappedItems.map((i) => i.catalogProductId),
      ),
    );

    const externalInvitationIds: string[] = [];

    const sent = await this.prisma.$transaction(async (tx) => {
      // Create external supplier invitations (idempotent – draft may have already created them)
      for (const extId of externalIds) {
        const existing = await tx.externalSupplierInvitation.findFirst({
          where: { rfqId: id, externalSupplierId: extId },
          select: { id: true },
        });
        if (existing) {
          externalInvitationIds.push(existing.id);
          continue;
        }
        const inv = await tx.externalSupplierInvitation.create({
          data: {
            rfqId: id,
            externalSupplierId: extId,
            status: 'INVITED',
            token: crypto.randomUUID(),
            invitedAt: new Date(),
          },
          select: { id: true },
        });
        externalInvitationIds.push(inv.id);
      }

      // Persist catalog mapping items for external suppliers (replace existing mappings idempotently)
      if (dto.supplierMappings && rfq.items) {
        for (const mapping of dto.supplierMappings) {
          const invitation = await tx.externalSupplierInvitation.findFirst({
            where: {
              rfqId: id,
              externalSupplierId: mapping.externalSupplierId,
            },
            select: { id: true },
          });
          if (!invitation) continue;

          // Remove any stale mappings for this invitation so re-send is idempotent
          await tx.rfqCatalogMappingItem.deleteMany({
            where: { externalInvitationId: invitation.id },
          });
          for (const m of mapping.mappedItems) {
            const rfqItem = rfq.items[m.itemIndex];
            if (!rfqItem) continue;

            await tx.rfqCatalogMappingItem.create({
              data: {
                externalInvitationId: invitation.id,
                rfqItemId: rfqItem.id,
                catalogProductId: m.catalogProductId,
                productName: m.productName,
                unitPrice: m.unitPrice,
                discountPercent: m.discountPercent ?? null,
                quantity: m.quantity ?? null,
                promoQuantity: m.promoQuantity ?? null,
                freeQuantity: m.freeQuantity ?? null,
                manufacturer: m.manufacturer ?? null,
              },
            });
          }
        }
      }

      return this.materializeSend(orgId, user.id, id, platformIds, tx);
    });

    this.logger.log(
      `RFQ sent: ${sent.rfqNumber} suppliers=${allSupplierIds.length}`,
    );

    // Phase 2.3: notify each invited supplier's admins (immediate email).
    const inviteData = {
      rfqId: id,
      rfqNumber: rfq.rfqNumber,
      rfqTitle: rfq.title,
      actorOrgName: user.organization?.name,
      actorOrgId: user.organizationId ?? undefined,
      actorOrgLogo: user.organization?.logoUrl ?? null,
      deadline: rfq.deadline?.toISOString() ?? null,
    };
    await Promise.all([
      ...platformIds.map((supplierOrgId) =>
        this.notifications.notifyRfqInvitation(supplierOrgId, inviteData),
      ),
      ...externalInvitationIds.map((invId) =>
        this.notifications.notifyExternalSupplierRfqInvitation(
          invId,
          inviteData,
        ),
      ),
    ]);

    await this.activities.record({
      category: ActivityCategory.RFQ,
      action: ActivityAction.SENT,
      title: `RFQ sent: ${rfq.rfqNumber}`,
      message: `Sent ${rfq.rfqNumber} to ${allSupplierIds.length} supplier(s)`,
      organizationId: orgId,
      actor: user,
      data: { rfqId: id, rfqNumber: rfq.rfqNumber },
      entityType: 'rfq',
      entityId: id,
    });
    return sent;
  }

  async cancel(user: AuthenticatedUser, id: string) {
    assertPharmacy(user);
    return this.transition(user, id, RfqStatus.CANCELLED, AuditAction.CANCEL);
  }

  async reopen(user: AuthenticatedUser, id: string) {
    assertPharmacy(user);
    return this.transition(user, id, RfqStatus.IN_REVIEW, AuditAction.UPDATE);
  }

  async close(user: AuthenticatedUser, id: string, dto: CloseRfqDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');
    assertTransition(rfq.status, RfqStatus.CLOSED);

    if (!dto.force) {
      const open = await this.awardRepo.countNonTerminalForRfq(id);
      if (open > 0) raise('RFQ_OPEN_ALLOCATIONS');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const closed = await this.rfqRepo.setStatus(id, RfqStatus.CLOSED, {}, tx);
      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_RFQ,
          entityId: id,
          organizationId: orgId,
          userId: user.id,
          changes: {
            status: RfqStatus.CLOSED,
            ...(dto.force && { forced: true }),
            ...(dto.outcomeNotes && { outcomeNotes: dto.outcomeNotes }),
          },
        },
        tx,
      );
      return closed;
    });

    // Phase 2.3: procurement closed → notify each awarded supplier's admins.
    const allocations = await this.awardRepo.findActiveForRfq(id);
    const supplierOrgIds = [
      ...new Set(allocations.map((a) => a.supplierOrgId).filter(Boolean)),
    ] as string[];
    const closedData = {
      rfqId: id,
      rfqNumber: rfq.rfqNumber,
      rfqTitle: rfq.title,
      actorOrgName: user.organization?.name,
      actorOrgId: user.organizationId ?? undefined,
      actorOrgLogo: user.organization?.logoUrl ?? null,
      forced: dto.force === true,
    };
    await Promise.all(
      supplierOrgIds.map((supplierOrgId) =>
        this.notifications.notifyProcurementClosed(supplierOrgId, closedData),
      ),
    );

    // Notify invited suppliers that were NOT selected, so they can react
    // (e.g. re-quote on the next cycle) instead of waiting indefinitely.
    const invited = await this.invitationRepo.findForRfq(id);
    const awarded = new Set(supplierOrgIds);
    const losingSupplierOrgIds = [
      ...new Set(invited.map((inv) => inv.supplierOrgId).filter(Boolean)),
    ].filter((orgId) => !awarded.has(orgId));
    await Promise.all(
      losingSupplierOrgIds.map((supplierOrgId) =>
        this.notifications.notifyRfqFinalized(supplierOrgId, closedData),
      ),
    );

    await this.activities.record({
      category: ActivityCategory.PROCUREMENT,
      action: ActivityAction.CLOSED,
      title: `Procurement closed: ${rfq.rfqNumber}`,
      message: `${rfq.rfqNumber} was closed${dto.force ? ' (forced)' : ''}`,
      organizationId: orgId,
      actor: user,
      data: { rfqId: id, rfqNumber: rfq.rfqNumber, forced: dto.force === true },
      entityType: 'rfq',
      entityId: id,
    });
    return result;
  }

  private async transition(
    user: AuthenticatedUser,
    id: string,
    to: RfqStatus,
    action: AuditAction,
  ) {
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');
    assertTransition(rfq.status, to);

    return this.prisma
      .$transaction(async (tx) => {
        const result = await this.rfqRepo.setStatus(id, to, {}, tx);
        await this.auditRepo.record(
          {
            action,
            entity: ENTITY_RFQ,
            entityId: id,
            organizationId: orgId,
            userId: user.id,
            changes: { status: to },
          },
          tx,
        );
        return result;
      })
      .then((result) => {
        const isCancel = to === RfqStatus.CANCELLED;
        void this.activities.record({
          category: ActivityCategory.RFQ,
          action: isCancel ? ActivityAction.CANCELED : ActivityAction.UPDATED,
          title: `${isCancel ? 'RFQ canceled' : 'RFQ reopened'}: ${result.rfqNumber}`,
          message: isCancel
            ? `${result.rfqNumber} was canceled`
            : `${result.rfqNumber} moved back to in review`,
          organizationId: orgId,
          actor: user,
          data: { rfqId: id, rfqNumber: result.rfqNumber, status: to },
          entityType: 'rfq',
          entityId: id,
        });
        return result;
      });
  }

  // -------------------------------------------------------------------------
  // Supplier invitations
  // -------------------------------------------------------------------------

  /** Pharmacy view of all invitation statuses for one of its RFQs. */
  async getInvitations(user: AuthenticatedUser, id: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    return this.invitationRepo.findForRfq(id);
  }

  /**
   * Server-side paginated line items for the RFQ detail page. The display
   * table never receives the full item set — only the requested page.
   */
  async listItems(user: AuthenticatedUser, id: string, query: ListRfqQueryDto) {
    const orgId = requireOrgId(user);

    if (user.organization?.type === 'SUPPLIER') {
      const invitation = await this.invitationRepo.findForRfqAndSupplier(
        id,
        orgId,
      );
      if (!invitation) raise('INVITATION_NOT_FOUND');

      const rfq = await this.rfqRepo.findByIdForSupplier(id);
      if (!rfq || !SUPPLIER_VISIBLE_STATUSES.includes(rfq.status)) {
        raise('RFQ_NOT_FOUND');
      }
    } else {
      assertPharmacy(user);
      const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
      if (!rfq) raise('RFQ_NOT_FOUND');
    }

    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ITEM_ALLOWED_SORT,
    );

    const [rows, total] = await this.rfqRepo.findItemsPage(
      id,
      { search: query.search },
      {
        orderBy,
        skip,
        take,
      },
    );

    return toPaginatedResult(rows, total, page, limit);
  }

  /**
   * Server-side paginated invited suppliers (platform + external merged) for
   * the RFQ detail page. The two invitation tables cannot be UNIONed in a
   * single Prisma query, so both are fetched (each is small and indexed) and
   * merged, filtered, sorted and sliced here.
   */
  async listSuppliers(
    user: AuthenticatedUser,
    id: string,
    query: ListRfqQueryDto,
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      SUPPLIER_ALLOWED_SORT,
    );

    const [invitations, externalInvitations] = await Promise.all([
      this.rfqRepo.findInvitationsForRfq(id),
      this.rfqRepo.findExternalInvitationsForRfq(id),
    ]);

    const term = query.search?.trim().toLowerCase();
    const matches = (value?: string | null) =>
      !term || (value ?? '').toLowerCase().includes(term);

    type SupplierRow = {
      id: string;
      orgId?: string;
      name: string;
      email: string | null;
      type: 'Platform' | 'External';
      status: string;
      mappedCount: number;
      createdAt: Date;
      externalSupplier?: {
        id: string;
        name: string;
        email: string | null;
        contactPerson: string | null;
      };
    };

    const rows: SupplierRow[] = [];
    const statusFilter = query.invitationStatus
      ? String(query.invitationStatus)
      : undefined;
    for (const inv of invitations) {
      if (statusFilter && String(inv.status) !== statusFilter) continue;
      const name = inv.supplierOrg?.name ?? '';
      if (!matches(name) && !matches(inv.supplierOrg?.email)) continue;
      rows.push({
        id: inv.id,
        orgId: inv.supplierOrg?.id,
        name: name || 'Unknown',
        email: inv.supplierOrg?.email ?? null,
        type: 'Platform',
        status: String(inv.status),
        mappedCount: 0,
        createdAt: inv.createdAt,
      });
    }
    for (const inv of externalInvitations) {
      if (statusFilter && String(inv.status) !== statusFilter) continue;
      const name = inv.externalSupplier.name ?? '';
      if (!matches(name) && !matches(inv.externalSupplier.email)) continue;
      rows.push({
        id: inv.id,
        name: name || 'Unknown',
        email: inv.externalSupplier.email ?? null,
        type: 'External',
        status: String(inv.status),
        mappedCount: inv._count?.catalogMappingItems ?? 0,
        createdAt: inv.createdAt,
        externalSupplier: {
          id: inv.externalSupplier.id,
          name: inv.externalSupplier.name,
          email: inv.externalSupplier.email ?? null,
          contactPerson: inv.externalSupplier.contactPerson ?? null,
        },
      });
    }

    const [sortKey, sortDir] =
      Object.entries(orderBy)[0] ?? (['createdAt', 'desc'] as const);
    const dir = sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      const va = (a as unknown as Record<string, string | number | Date>)[
        sortKey
      ];
      const vb = (b as unknown as Record<string, string | number | Date>)[
        sortKey
      ];
      if (typeof va === 'number' && typeof vb === 'number') {
        return (va - vb) * dir;
      }
      const sa = va instanceof Date ? va.toISOString() : String(va ?? '');
      const sb = vb instanceof Date ? vb.toISOString() : String(vb ?? '');
      return sa.localeCompare(sb) * dir;
    });

    const total = rows.length;
    return toPaginatedResult(rows.slice(skip, skip + take), total, page, limit);
  }

  /**
   * Add suppliers to an existing RFQ (platform and/or external).
   * Allowed until the RFQ is closed or cancelled.
   */
  async addSuppliers(
    user: AuthenticatedUser,
    id: string,
    dto: AddSuppliersDto,
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(id, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');
    const editableStatuses = new Set<RfqStatus>([
      RfqStatus.DRAFT,
      RfqStatus.SENT,
      RfqStatus.IN_REVIEW,
    ]);
    if (!editableStatuses.has(rfq.status)) {
      raise('RFQ_NOT_EDITABLE');
    }

    const platformIds = dto.supplierIds ? [...new Set(dto.supplierIds)] : [];
    const externalIds = dto.externalSupplierIds
      ? [...new Set(dto.externalSupplierIds)]
      : [];
    const allSupplierIds = [...platformIds, ...externalIds];

    if (allSupplierIds.length === 0) raise('RFQ_NO_SUPPLIERS');

    // Validate platform suppliers
    if (platformIds.length > 0) {
      const valid = await this.orgRepo.findActiveSupplierIds(platformIds);
      if (valid.length !== platformIds.length) raise('INVALID_SUPPLIER');
    }

    // Validate external suppliers
    if (externalIds.length > 0) {
      const valid = await this.prisma.externalSupplier.findMany({
        where: { id: { in: externalIds }, pharmacyId: orgId, deletedAt: null },
        select: { id: true },
      });
      if (valid.length !== externalIds.length) raise('INVALID_SUPPLIER');
    }

    await this.assertCatalogProductsOwned(
      orgId,
      (dto.supplierMappings ?? []).flatMap((m) =>
        m.mappedItems.map((i) => i.catalogProductId),
      ),
    );

    const newExternalInvitationIds: string[] = [];

    const result = await this.prisma.$transaction(async (tx) => {
      // Create platform supplier invitations
      if (platformIds.length > 0) {
        await this.invitationRepo.createForRfq(
          id,
          [...new Set(platformIds)],
          tx,
        );
      }

      // Create external supplier invitations
      for (const extId of externalIds) {
        const exists = await tx.externalSupplierInvitation.findFirst({
          where: { rfqId: id, externalSupplierId: extId },
          select: { id: true },
        });
        if (exists) continue;

        const inv = await tx.externalSupplierInvitation.create({
          data: {
            rfqId: id,
            externalSupplierId: extId,
            status: 'INVITED',
            token: crypto.randomUUID(),
            invitedAt: new Date(),
          },
          select: { id: true },
        });
        newExternalInvitationIds.push(inv.id);
      }

      // Persist catalog mapping items for external suppliers
      if (dto.supplierMappings && rfq.items) {
        for (const mapping of dto.supplierMappings) {
          const invitation = await tx.externalSupplierInvitation.findFirst({
            where: {
              rfqId: id,
              externalSupplierId: mapping.externalSupplierId,
            },
            select: { id: true },
          });
          if (!invitation) continue;

          for (const m of mapping.mappedItems) {
            const rfqItem = rfq.items[m.itemIndex];
            if (!rfqItem) continue;

            await tx.rfqCatalogMappingItem.create({
              data: {
                externalInvitationId: invitation.id,
                rfqItemId: rfqItem.id,
                catalogProductId: m.catalogProductId,
                productName: m.productName,
                unitPrice: m.unitPrice,
                discountPercent: m.discountPercent ?? null,
                quantity: m.quantity ?? null,
                promoQuantity: m.promoQuantity ?? null,
                freeQuantity: m.freeQuantity ?? null,
                manufacturer: m.manufacturer ?? null,
              },
            });
          }
        }
      }

      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_RFQ,
          entityId: id,
          organizationId: orgId,
          userId: user.id,
          changes: {
            addedPlatformSuppliers: platformIds.length,
            addedExternalSuppliers: externalIds.length,
          },
        },
        tx,
      );

      return this.rfqRepo.findByIdInOrg(id, orgId);
    });

    // Notify new external suppliers
    if (newExternalInvitationIds.length > 0) {
      const inviteData = {
        rfqId: id,
        rfqNumber: rfq.rfqNumber,
        rfqTitle: rfq.title,
        actorOrgName: user.organization?.name,
        actorOrgId: user.organizationId ?? undefined,
        actorOrgLogo: user.organization?.logoUrl ?? null,
        deadline: rfq.deadline?.toISOString() ?? null,
      };
      await Promise.all(
        newExternalInvitationIds.map((invId) =>
          this.notifications.notifyExternalSupplierRfqInvitation(
            invId,
            inviteData,
          ),
        ),
      );
    }

    return result;
  }

  /**
   * Resend an invite email to an already-invited supplier.
   *
   * - Platform supplier: re-fires the in-app notification + email.
   * - External supplier: rotates the portal token so the old link is
   *   invalidated, then sends a fresh invitation email.
   *
   * Blocked for invitations whose status is SUBMITTED or DECLINED —
   * there's nothing to re-invite at that point.
   *
   * Rate-limited: INVITE_RESEND_COOLDOWN_HOURS (default 24) must elapse
   * between resend calls per invitation.
   */
  async resendInvite(
    user: AuthenticatedUser,
    rfqId: string,
    invitationId: string,
    type: 'platform' | 'external',
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const cooldownHours = this.config.get<number>(
      'INVITE_RESEND_COOLDOWN_HOURS',
      24,
    );
    const cooldownMs = cooldownHours * 60 * 60 * 1000;

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const inviteData = {
      rfqId,
      rfqNumber: rfq.rfqNumber,
      rfqTitle: rfq.title,
      actorOrgName: user.organization?.name,
      actorOrgId: user.organizationId ?? undefined,
      actorOrgLogo: user.organization?.logoUrl ?? null,
      deadline: rfq.deadline?.toISOString() ?? null,
    };

    if (type === 'external') {
      const inv = await this.prisma.externalSupplierInvitation.findUnique({
        where: { id: invitationId, rfqId },
        select: { id: true, status: true, lastInviteSentAt: true },
      });
      if (!inv) raise('RFQ_INVITATION_NOT_FOUND');
      if (inv.status === 'SUBMITTED' || inv.status === 'DECLINED') {
        raise('RFQ_INVITE_NOT_RESENDABLE');
      }

      if (inv.lastInviteSentAt) {
        const elapsed = Date.now() - inv.lastInviteSentAt.getTime();
        if (elapsed < cooldownMs) {
          const availableIn = Math.ceil((cooldownMs - elapsed) / 3600000);
          raise('RFQ_INVITE_COOLDOWN', {
            message: `Invite was recently sent. Please wait ${availableIn} hour${availableIn !== 1 ? 's' : ''} before resending.`,
          });
        }
      }

      // Rotate token + stamp time atomically
      await this.prisma.externalSupplierInvitation.update({
        where: { id: invitationId },
        data: { token: crypto.randomUUID(), lastInviteSentAt: new Date() },
      });

      await this.notifications.notifyExternalSupplierRfqInvitation(
        invitationId,
        inviteData,
      );
    } else {
      const inv = await this.prisma.supplierInvitation.findUnique({
        where: { id: invitationId, rfqId },
        select: {
          id: true,
          status: true,
          supplierOrgId: true,
          lastInviteSentAt: true,
        },
      });
      if (!inv) raise('RFQ_INVITATION_NOT_FOUND');
      if (inv.status === 'SUBMITTED' || inv.status === 'DECLINED') {
        raise('RFQ_INVITE_NOT_RESENDABLE');
      }

      if (inv.lastInviteSentAt) {
        const elapsed = Date.now() - inv.lastInviteSentAt.getTime();
        if (elapsed < cooldownMs) {
          const availableIn = Math.ceil((cooldownMs - elapsed) / 3600000);
          raise('RFQ_INVITE_COOLDOWN', {
            message: `Invite was recently sent. Please wait ${availableIn} hour${availableIn !== 1 ? 's' : ''} before resending.`,
          });
        }
      }

      await this.prisma.supplierInvitation.update({
        where: { id: invitationId },
        data: { lastInviteSentAt: new Date() },
      });

      await this.notifications.notifyRfqInvitation(
        inv.supplierOrgId,
        inviteData,
      );
    }

    this.logger.log(
      `Invite resent: rfq=${rfqId} invitation=${invitationId} type=${type}`,
    );

    return { message: 'Invitation resent successfully' };
  }

  /**
   * Get catalog mappings for an external supplier invitation.
   */
  async getExternalMappings(
    user: AuthenticatedUser,
    rfqId: string,
    invitationId: string,
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const invitation = await this.prisma.externalSupplierInvitation.findUnique({
      where: { id: invitationId, rfqId },
      select: { id: true, externalSupplierId: true },
    });
    if (!invitation) raise('INVITATION_NOT_FOUND');

    const mappings = await this.prisma.rfqCatalogMappingItem.findMany({
      where: { externalInvitationId: invitationId },
      select: {
        id: true,
        rfqItemId: true,
        catalogProductId: true,
        productName: true,
        unitPrice: true,
        discountPercent: true,
        quantity: true,
        promoQuantity: true,
        freeQuantity: true,
        manufacturer: true,
        rfqItem: {
          select: {
            id: true,
            productName: true,
            quantity: true,
            specifications: true,
          },
        },
        catalogProduct: {
          select: {
            id: true,
            productName: true,
            unitPrice: true,
            discountPercent: true,
            promoQuantity: true,
            freeQuantity: true,
            manufacturer: true,
            catalogId: true,
          },
        },
      },
    });

    return mappings;
  }

  /**
   * Pharmacy updates catalog mappings for an external supplier invitation.
   * Only allowed if no quotation has been submitted yet for this RFQ + external supplier.
   */
  async updateExternalMappings(
    user: AuthenticatedUser,
    rfqId: string,
    invitationId: string,
    dto: UpdateCatalogMappingsDto,
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const invitation = await this.prisma.externalSupplierInvitation.findUnique({
      where: { id: invitationId, rfqId },
      select: { id: true, externalSupplierId: true },
    });
    if (!invitation) raise('INVITATION_NOT_FOUND');

    // Every mapping must point at an item of this RFQ and at a product
    // from the caller's own catalogs.
    const rfqItemIds = new Set(rfq.items.map((i) => i.id));
    if (dto.mappings.some((m) => !rfqItemIds.has(m.rfqItemId))) {
      raise('QUOTATION_INVALID_ITEM', {
        message: 'A mapped item does not belong to this RFQ',
      });
    }
    await this.assertCatalogProductsOwned(
      orgId,
      dto.mappings.map((m) => m.catalogProductId),
    );

    // Check if external supplier has already submitted a quotation
    const existingQuotation = await this.prisma.quotation.findFirst({
      where: {
        rfqId,
        externalSupplierId: invitation.externalSupplierId,
        deletedAt: null,
        status: 'SUBMITTED',
      },
      select: { id: true },
    });
    if (existingQuotation) raise('RFQ_QUOTATION_EXISTS');

    await this.prisma.$transaction(async (tx) => {
      // Delete existing mappings
      await tx.rfqCatalogMappingItem.deleteMany({
        where: { externalInvitationId: invitationId },
      });

      // Create new mappings
      for (const m of dto.mappings) {
        await tx.rfqCatalogMappingItem.create({
          data: {
            externalInvitationId: invitationId,
            rfqItemId: m.rfqItemId,
            catalogProductId: m.catalogProductId,
            productName: m.productName,
            unitPrice: m.unitPrice,
            discountPercent: m.discountPercent ?? null,
            quantity: m.quantity ?? null,
            promoQuantity: m.promoQuantity ?? null,
            freeQuantity: m.freeQuantity ?? null,
            manufacturer: m.manufacturer ?? null,
          },
        });
      }

      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_RFQ,
          entityId: rfqId,
          organizationId: orgId,
          userId: user.id,
          changes: {
            updatedCatalogMappings: invitationId,
            mappingCount: dto.mappings.length,
          },
        },
        tx,
      );
    });

    return { success: true, mappingCount: dto.mappings.length };
  }

  /** Suppliers list the RFQs they have been invited to. */
  async listInvited(user: AuthenticatedUser, query: ListRfqQueryDto) {
    assertSupplier(user);
    const orgId = requireOrgId(user);

    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_SORT,
    );

    const restricted = await this.requirements.isRestricted(orgId);

    // When no type filter is supplied the regular invited list always defaults
    // to STANDARD so that urgent requests are only visible on their own page.
    const effectiveType = query.type ?? 'STANDARD';

    const [rows, total] = await this.rfqRepo.findSupplierInvitedPage(
      orgId,
      {
        status: query.status,
        type: effectiveType,
        search: query.search,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: query.dateField,
      },
      {
        orderBy,
        skip: restricted ? 0 : skip,
        take,
      },
    );

    const entitlement = await this.paywall.getListEntitlement(
      orgId,
      FEATURE_KEYS.QUOTATION,
      total,
      take,
    );

    const mappedRows = rows.map((row) => {
      const { quotations, ...rest } = row;
      return {
        ...rest,
        myQuotation: quotations?.[0] ?? null,
      };
    });

    // Restricted orgs only see the first page (list access, no pagination).
    // The real total is returned so the UI can show an upgrade prompt on the
    // "next page" click instead of silently hiding the rest.
    if (restricted) {
      return toPaginatedResult(mappedRows, total, 1, limit, entitlement);
    }

    return toPaginatedResult(mappedRows, total, page, limit, entitlement);
  }

  /** Supplier declines an RFQ invitation. */
  async decline(user: AuthenticatedUser, id: string) {
    assertSupplier(user);
    const orgId = requireOrgId(user);

    const invitation = await this.invitationRepo.findForRfqAndSupplier(
      id,
      orgId,
    );
    if (!invitation) raise('INVITATION_NOT_FOUND');
    if (invitation.status === 'DECLINED' || invitation.status === 'SUBMITTED') {
      raise('INVITATION_ALREADY_RESPONDED');
    }

    // Cannot decline once the RFQ is no longer open (cancelled/closed/etc.).
    const rfq = await this.rfqRepo.findByIdForSupplier(id);
    if (!rfq || !SUPPLIER_VISIBLE_STATUSES.includes(rfq.status)) {
      raise('RFQ_NOT_FOUND');
    }

    await this.prisma.$transaction(async (tx) => {
      await this.invitationRepo.markDeclined(invitation.id, tx);
      // BUG-030: advance SENT -> IN_REVIEW on first decline so status reflects activity
      if (rfq.status === 'SENT') {
        await tx.rfq.update({
          where: { id },
          data: { status: 'IN_REVIEW' },
        });
      }
      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_INVITATION,
          entityId: invitation.id,
          organizationId: orgId,
          userId: user.id,
          changes: { status: 'DECLINED' },
        },
        tx,
      );
    });

    // Phase 2.3: notify the pharmacy's admins that a supplier declined.
    await this.notifications.notifySupplierDeclined(rfq.organizationId, {
      rfqId: id,
      rfqNumber: rfq.rfqNumber,
      rfqTitle: rfq.title,
      actorOrgName: user.organization?.name,
      actorOrgId: user.organizationId ?? undefined,
      actorOrgLogo: user.organization?.logoUrl ?? null,
    });

    await this.activities.record({
      category: ActivityCategory.RFQ,
      action: ActivityAction.DECLINED,
      title: `Invitation declined: ${rfq.rfqNumber}`,
      message: `${user.organization?.name ?? user.email} declined ${rfq.rfqNumber}`,
      organizationId: orgId,
      actor: user,
      data: { rfqId: id, rfqNumber: rfq.rfqNumber },
      entityType: 'rfq',
      entityId: id,
    });
    return { message: 'Invitation declined' };
  }

  // -------------------------------------------------------------------------
  // Internal helpers
  // -------------------------------------------------------------------------

  /** Create invitations + move an RFQ to SENT. Caller provides the tx. */
  private async materializeSend(
    orgId: string,
    userId: string,
    rfqId: string,
    supplierIds: string[],
    tx: Tx,
  ) {
    await this.invitationRepo.createForRfq(rfqId, supplierIds, tx);
    const sent = await this.rfqRepo.setStatus(
      rfqId,
      RfqStatus.SENT,
      { sentAt: new Date(), targetSuppliers: supplierIds },
      tx,
    );
    await this.auditRepo.record(
      {
        action: AuditAction.UPDATE,
        entity: ENTITY_RFQ,
        entityId: rfqId,
        organizationId: orgId,
        userId,
        changes: {
          status: RfqStatus.SENT,
          invitedSuppliers: supplierIds.length,
        },
      },
      tx,
    );
    return sent;
  }

  private async getAsSupplier(supplierOrgId: string, id: string) {
    const invitation = await this.invitationRepo.findForRfqAndSupplier(
      id,
      supplierOrgId,
    );
    if (!invitation) raise('INVITATION_NOT_FOUND');

    // Supplier-safe projection: never includes targetSuppliers, optimization
    // data, or competitor invitations. Drafts/terminal RFQs are not visible.
    const rfq = await this.rfqRepo.findByIdForSupplier(id);
    if (!rfq || !SUPPLIER_VISIBLE_STATUSES.includes(rfq.status)) {
      raise('RFQ_NOT_FOUND');
    }

    // First open marks the invitation VIEWED (idempotent: only from INVITED).
    await this.invitationRepo.markViewed(invitation.id);
    const viewed =
      invitation.status === 'INVITED'
        ? { ...invitation, status: 'VIEWED', viewedAt: new Date() }
        : invitation;

    // Include the supplier's own quotation reference so the frontend can show
    // a "View My Quotation" button without needing a separate API call.
    const myQuotation = await this.prisma.quotation.findFirst({
      where: { rfqId: id, organizationId: supplierOrgId, deletedAt: null },
      select: { id: true, status: true, version: true, submittedAt: true },
      orderBy: { version: 'desc' },
    });

    // URGENT only: how many suppliers have responded so far (count only —
    // identities stay hidden) so the UI can hide the respond CTA at the cap.
    let respondingCount: number | undefined;
    if (rfq.type === 'URGENT' && rfq.maxQuotations != null) {
      const respondents = await this.prisma.quotation.findMany({
        where: {
          rfqId: id,
          deletedAt: null,
          isLatestVersion: true,
          status: { in: ['SUBMITTED', 'IN_REVIEW', 'APPROVED'] },
          organizationId: { not: supplierOrgId },
        },
        select: { organizationId: true, externalSupplierId: true },
        distinct: ['organizationId', 'externalSupplierId'],
      });
      respondingCount = new Set(
        respondents.map((r) => r.organizationId ?? r.externalSupplierId),
      ).size;
    }

    // Suppliers only ever see their own invitation, never competitors'.
    const canRevise =
      rfq.type === 'URGENT' &&
      myQuotation != null &&
      myQuotation.status === 'SUBMITTED' &&
      myQuotation.version < 1 + URGENT_MAX_REVISIONS;

    return {
      ...rfq,
      invitation: viewed,
      myQuotation: myQuotation ?? null,
      ...(respondingCount !== undefined && { respondingCount }),
      ...(rfq.type === 'URGENT' && {
        maxRevisions: URGENT_MAX_REVISIONS,
        canRevise,
      }),
    };
  }
}
