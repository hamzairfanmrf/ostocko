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
  AwardAllocationRepository,
  RfqRepository,
  QuotationRepository,
  AuditLogRepository,
  PurchaseOrderRepository,
} from '@/repositories';
import type { AllocationCreateInput } from '@/repositories/award-allocation.repository';
import type { CreatePoInput } from '@/repositories/purchase-order.repository';
import { requireOrgId, assertPharmacy } from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import { ComparisonRebuildService } from '@/modules/comparison/comparison-rebuild.service';
import type { CreateAwardDto } from './dto/create-award.dto';

import { ENTITY_AWARD, RFQ_AWARDABLE_STATUSES } from './award.constants';

@Injectable()
export class AwardService {
  private readonly logger = new Logger(AwardService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly awardRepo: AwardAllocationRepository,
    private readonly rfqRepo: RfqRepository,
    private readonly quotationRepo: QuotationRepository,
    private readonly auditRepo: AuditLogRepository,
    private readonly poRepo: PurchaseOrderRepository,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
    private readonly comparisonRebuild: ComparisonRebuildService,
  ) {}

  // -------------------------------------------------------------------------
  // Pharmacy: create awards
  // -------------------------------------------------------------------------

  /** Pharmacy awards quantities across supplier quotations for one RFQ. */
  async award(user: AuthenticatedUser, rfqId: string, dto: CreateAwardDto) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');
    if (!RFQ_AWARDABLE_STATUSES.includes(rfq.status)) {
      raise('RFQ_NOT_AWARDABLE');
    }

    // Requested quantity per RFQ item.
    const rfqItemById = new Map<string, { id: string; quantity: number }>();
    for (const item of rfq.items) {
      rfqItemById.set(item.id, { id: item.id, quantity: item.quantity });
    }

    // Load every referenced quotation line in one query, scoped to this RFQ.
    const ids = dto.allocations.map((a) => a.quotationItemId);
    const items = await this.quotationRepo.findItemsByIds(ids, rfqId);
    const itemById = new Map(items.map((qi) => [qi.id, qi]));

    // Resolve each supplier's latest quotation version once up front, so the
    // per-allocation loop below is a map lookup instead of a query each pass.
    // A supplier is identified by either organizationId (platform) or externalSupplierId.
    const toSupplierKey = (qi: (typeof items)[number]): string => {
      const orgId = qi.quotation.organizationId;
      const extId = qi.quotation.externalSupplierId;
      if (orgId) return `org:${orgId}`;
      if (extId) return `ext:${extId}`;
      raise('AWARD_NO_SUPPLIER');
    };
    const supKeys = [...new Set(items.map(toSupplierKey))];

    const latestVersionByKey = new Map<string, number>(
      await Promise.all(
        supKeys.map(async (sk) => {
          const [prefix, sid] = sk.split(':');
          const version =
            prefix === 'ext'
              ? await this.quotationRepo.latestVersionForExternalSupplier(
                  rfqId,
                  sid,
                )
              : await this.quotationRepo.latestVersionForSupplier(rfqId, sid);
          return [sk, version] as const;
        }),
      ),
    );

    // Per-line validation that does not depend on other concurrent awards. The
    // cross-allocation checks (over-allocation) run inside the serialized
    // transaction below where the view is stable.
    const newSumByItem = new Map<string, number>();
    const allocationsByItem = new Map<string, CreateAwardDto['allocations']>();
    const rows: AllocationCreateInput[] = [];

    for (const a of dto.allocations) {
      const qi = itemById.get(a.quotationItemId);
      // Must reference a live quotation line on this RFQ.
      if (!qi || qi.quotation.deletedAt) raise('AWARD_INVALID_QUOTATION_ITEM');
      if (qi.quotation.rfqId !== rfqId) raise('AWARD_INVALID_QUOTATION_ITEM');

      // Awards must come from the supplier's latest quotation version.
      const sk = toSupplierKey(qi);
      const latest = latestVersionByKey.get(sk);
      if (qi.quotation.version !== latest) raise('AWARD_NOT_LATEST_QUOTATION');

      if (qi.availableQuantity != null && qi.availableQuantity <= 0) {
        raise('AWARD_ITEM_UNAVAILABLE');
      }

      const rfqItem = rfqItemById.get(qi.rfqItemId);
      if (!rfqItem) raise('AWARD_INVALID_QUOTATION_ITEM');

      // Cannot award more than the supplier can supply.
      const cap = qi.availableQuantity ?? rfqItem.quantity;
      if (a.awardedQuantity > cap) raise('AWARD_EXCEEDS_AVAILABLE');

      newSumByItem.set(
        qi.rfqItemId,
        (newSumByItem.get(qi.rfqItemId) ?? 0) + a.awardedQuantity,
      );
      const bucket = allocationsByItem.get(qi.rfqItemId) ?? [];
      bucket.push(a);
      allocationsByItem.set(qi.rfqItemId, bucket);

      const orderedQty = rfqItem.quantity;
      const rawUnitPrice = Number(qi.unitPrice);
      const discountPct =
        qi.discountPercent != null ? Number(qi.discountPercent) : 0;
      const promoQty = qi.promoQuantity ?? 0;
      const freeQty = qi.freeQuantity ?? 0;

      let totalFree = 0;
      if (promoQty > 0 && freeQty > 0) {
        totalFree = Math.floor(orderedQty / promoQty) * freeQty;
      } else if (freeQty > 0) {
        totalFree = freeQty;
      }

      const priceAfterDiscount = rawUnitPrice * (1 - discountPct / 100);
      const effectiveQty = Math.max(0, orderedQty - totalFree);
      const effectiveTotal = priceAfterDiscount * effectiveQty;
      const effectiveUnitCost =
        Math.round((effectiveTotal / orderedQty) * 10000) / 10000;

      const row: AllocationCreateInput = {
        organizationId: orgId,
        rfqId,
        rfqItemId: qi.rfqItemId,
        quotationId: qi.quotation.id,
        quotationItemId: qi.id,
        awardedById: user.id,
        awardedQuantity: a.awardedQuantity,
        awardedUnitPrice: effectiveUnitCost,
        overAwardReason: a.overAwardReason,
        expectedDeliveryDate: a.expectedDeliveryDate
          ? new Date(a.expectedDeliveryDate)
          : undefined,
      };
      const [prefix, sid] = sk.split(':');
      if (prefix === 'ext') {
        row.externalSupplierId = sid;
      } else {
        row.supplierOrgId = sid;
      }
      rows.push(row);
    }

    await this.prisma.$transaction(async (tx) => {
      // Serialize concurrent awards on this RFQ so the over-allocation check
      // below sees every already-persisted allocation.
      await this.rfqRepo.lockById(rfqId, tx);

      // Existing active allocations: per-item awarded sums for over-allocation check.
      const existing = await this.awardRepo.findActiveForRfq(rfqId, tx);
      const existingSumByItem = new Map<string, number>();
      for (const e of existing) {
        existingSumByItem.set(
          e.rfqItemId,
          (existingSumByItem.get(e.rfqItemId) ?? 0) + e.awardedQuantity,
        );
      }

      // Over-award rule: when total exceeds requested, every contributing new
      // allocation for that item must justify the over-award.
      for (const [rfqItemId, allocations] of allocationsByItem) {
        const rfqItem = rfqItemById.get(rfqItemId);
        if (!rfqItem) continue;
        const total =
          (existingSumByItem.get(rfqItemId) ?? 0) +
          (newSumByItem.get(rfqItemId) ?? 0);
        if (total > rfqItem.quantity) {
          const allJustified = allocations.every((a) => a.overAwardReason);
          if (!allJustified) raise('AWARD_OVER_ALLOCATION');
        }
      }

      await this.awardRepo.createMany(rows, tx);

      // Mark each source quotation approved (deduped).
      const quotationIds = new Set(rows.map((r) => r.quotationId));
      for (const quotationId of quotationIds) {
        await this.quotationRepo.setStatus(
          quotationId,
          QuotationStatus.APPROVED,
          { approvedAt: new Date() },
          tx,
        );
      }

      // First award moves the RFQ into review; never finalized here.
      if (rfq.status === RfqStatus.SENT) {
        await this.rfqRepo.setStatus(rfqId, RfqStatus.IN_REVIEW, {}, tx);
      }

      // Create one PurchaseOrder per unique supplier using the repository
      // (poRepo.generatePoNumber runs inside tx to prevent concurrent same-count reads).
      const bySupplier = new Map<string, typeof rows>();
      for (const row of rows) {
        const sid = row.externalSupplierId ?? row.supplierOrgId!;
        const bucket = bySupplier.get(sid) ?? [];
        bucket.push(row);
        bySupplier.set(sid, bucket);
      }
      for (const [, supplierRows] of bySupplier) {
        const poNumber = await this.poRepo.generatePoNumber(tx, orgId);
        const poData: CreatePoInput = {
          poNumber,
          organizationId: orgId,
          rfqId,
          createdById: user.id,
          items: supplierRows.map((r) => ({
            rfqItemId: r.rfqItemId,
            quotationItemId: r.quotationItemId,
            quantity: r.awardedQuantity,
            unitPrice: r.awardedUnitPrice,
            currency: itemById.get(r.quotationItemId)?.currency ?? undefined,
          })),
        };
        const row0 = supplierRows[0];
        if (row0.externalSupplierId) {
          poData.externalSupplierId = row0.externalSupplierId;
        } else {
          poData.supplierOrgId = row0.supplierOrgId;
        }
        await this.poRepo.createWithItems(tx, poData);
      }

      await this.auditRepo.record(
        {
          action: AuditAction.APPROVE,
          entity: ENTITY_AWARD,
          entityId: rfqId,
          organizationId: orgId,
          userId: user.id,
          changes: {
            allocations: dto.allocations.length,
            purchaseOrders: bySupplier.size,
          },
        },
        tx,
      );
    });

    this.logger.log(
      `Award created: rfq=${rfqId} org=${orgId} allocations=${dto.allocations.length}`,
    );

    // Notify each awarded platform supplier's admins. Runs after the transaction
    // commits; a notification failure must not roll back successfully-created awards.
    const awardedSupplierOrgIds = [
      ...new Set(rows.map((r) => r.supplierOrgId).filter(Boolean)),
    ] as string[];
    const awardData = {
      rfqId,
      rfqNumber: rfq.rfqNumber,
      rfqTitle: rfq.title,
      actorOrgName: user.organization?.name,
      actorOrgId: user.organizationId ?? undefined,
      actorOrgLogo: user.organization?.logoUrl ?? null,
    };
    try {
      await Promise.all(
        awardedSupplierOrgIds.map((supplierOrgId) =>
          this.notifications.notifySupplierAwarded(supplierOrgId, awardData),
        ),
      );
    } catch (err) {
      this.logger.error(
        `Failed to send supplier award notifications for rfq=${rfqId}`,
        err,
      );
    }

    await this.comparisonRebuild.updateAwardedQuantities(rfqId);

    const supplierCount = new Set(
      rows.map((r) => r.externalSupplierId ?? r.supplierOrgId),
    ).size;
    await this.activities.record({
      category: ActivityCategory.PROCUREMENT,
      action: ActivityAction.AWARDED,
      title: `Award created: ${rfq.rfqNumber}`,
      message: `${dto.allocations.length} allocation(s) across ${supplierCount} supplier(s)`,
      organizationId: orgId,
      actor: user,
      data: {
        rfqId,
        rfqNumber: rfq.rfqNumber,
        allocations: dto.allocations.length,
      },
      entityType: 'rfq',
      entityId: rfqId,
    });

    return this.awardRepo.findForRfq(rfqId);
  }

  // -------------------------------------------------------------------------
  // Reads
  // -------------------------------------------------------------------------

  /** Pharmacy lists all awards it issued for one of its RFQs. */
  async listForRfq(user: AuthenticatedUser, rfqId: string) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    return this.awardRepo.findForRfq(rfqId);
  }
}
