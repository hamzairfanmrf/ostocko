import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  ActivityAction,
  ActivityCategory,
  AuditAction,
  AwardOutcomeStatus,
  RfqStatus,
} from '@db';
import { raise } from '@/common/errors/app-errors';
import { PrismaService } from '@/prisma/prisma.service';
import {
  AwardAllocationRepository,
  AuditLogRepository,
  SupplierInvitationRepository,
} from '@/repositories';
import { requireOrgId, assertPharmacy } from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import type { RecordOutcomeDto } from './dto/record-outcome.dto';
import { ENTITY_AWARD } from './award.constants';

const RFQ_AUTO_CLOSEABLE_STATUSES: RfqStatus[] = [
  RfqStatus.SENT,
  RfqStatus.IN_REVIEW,
];

@Injectable()
export class AwardOutcomeService {
  private readonly logger = new Logger(AwardOutcomeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly awardRepo: AwardAllocationRepository,
    private readonly auditRepo: AuditLogRepository,
    @Optional() private readonly invitationRepo?: SupplierInvitationRepository,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly activities?: ActivityService,
  ) {}

  /**
   * Pharmacy records the delivery outcome for a single award allocation.
   *
   * `deliveredQuantity` is the authoritative running total for the allocation,
   * not a per-event increment: each call overwrites the prior value (and the
   * derived status / on-time flag), so re-recording a higher number reflects a
   * later, fuller delivery rather than adding to it.
   */
  async recordOutcome(
    user: AuthenticatedUser,
    allocationId: string,
    dto: RecordOutcomeDto,
  ) {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const allocation = await this.awardRepo.findByIdWithRfq(allocationId);
    if (!allocation || allocation.organizationId !== orgId) {
      raise('AWARD_NOT_FOUND');
    }
    if (allocation.outcomeStatus === AwardOutcomeStatus.CLOSED) {
      raise('OUTCOME_ALREADY_CLOSED');
    }
    if (dto.deliveredQuantity > allocation.awardedQuantity) {
      raise('OUTCOME_EXCEEDS_AWARDED');
    }

    const expected = dto.expectedDeliveryDate
      ? new Date(dto.expectedDeliveryDate)
      : allocation.expectedDeliveryDate;
    const actual = dto.actualDeliveryDate
      ? new Date(dto.actualDeliveryDate)
      : allocation.actualDeliveryDate;
    const deliveredOnTime = actual && expected ? actual <= expected : null;

    let outcomeStatus: AwardOutcomeStatus;
    if (dto.close === true) {
      outcomeStatus = AwardOutcomeStatus.CLOSED;
    } else if (dto.deliveredQuantity >= allocation.awardedQuantity) {
      outcomeStatus = AwardOutcomeStatus.DELIVERED;
    } else if (dto.deliveredQuantity > 0) {
      outcomeStatus = AwardOutcomeStatus.PARTIALLY_DELIVERED;
    } else {
      outcomeStatus = AwardOutcomeStatus.PENDING_DELIVERY;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // Lock the allocation row to prevent concurrent outcome updates from racing.
      await this.awardRepo.lockById(allocationId, tx);

      const result = await this.awardRepo.recordOutcome(
        allocationId,
        {
          deliveredQuantity: dto.deliveredQuantity,
          actualDeliveryDate: actual,
          expectedDeliveryDate: expected,
          deliveredOnTime,
          outcomeStatus,
          outcomeNotes: dto.outcomeNotes,
          outcomeRecordedAt: new Date(),
        },
        tx,
      );
      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: ENTITY_AWARD,
          entityId: allocationId,
          organizationId: orgId,
          userId: user.id,
          changes: {
            outcomeStatus,
            deliveredQuantity: dto.deliveredQuantity,
          },
        },
        tx,
      );
      return result;
    });

    this.logger.log(
      `Outcome recorded: allocation=${allocationId} status=${outcomeStatus} delivered=${dto.deliveredQuantity}`,
    );
    // NOTE: "delivery recorded" notification (later phase) hooks here.

    // Auto-close: if every item's awarded quantity now satisfies the requested
    // quantity and every allocation is in a terminal state, close the RFQ so
    // the pharmacy does not have to do it manually.
    // Failures are logged only — the outcome itself must not roll back.
    try {
      await this.maybeAutoCloseRfq(
        allocation.rfqId ?? allocation.rfq?.id,
        user,
      );
    } catch (err) {
      this.logger.warn(
        `Auto-close check failed for rfq=${allocation.rfqId ?? allocation.rfq?.id}: ${(err as Error).message}`,
      );
    }

    return updated;
  }

  /**
   * Close an RFQ automatically when all products/qty are satisfied.
   * Criteria (applies to both STANDARD RFQs and URGENT orders):
   *  - RFQ status is SENT or IN_REVIEW (already awardable)
   *  - At least one award allocation exists
   *  - Every allocation is DELIVERED or CLOSED
   *  - For every RfqItem, sum(awardedQuantity) >= requested quantity
   * When all hold, transition RFQ → CLOSED inside a transaction and emit
   * the same audit / notification / activity side-effects as the manual
   * `POST /rfqs/:id/close` flow (best-effort, never throws).
   */
  private async maybeAutoCloseRfq(
    rfqId: string | undefined,
    actor: AuthenticatedUser,
  ): Promise<void> {
    if (!rfqId) return;

    const rfq = await this.prisma.rfq.findUnique({
      where: { id: rfqId },
      select: {
        id: true,
        rfqNumber: true,
        title: true,
        status: true,
        organizationId: true,
        type: true,
        items: {
          where: { deletedAt: null },
          select: { id: true, quantity: true },
        },
      },
    });
    if (!rfq) return;
    if (!RFQ_AUTO_CLOSEABLE_STATUSES.includes(rfq.status)) return;
    if (rfq.items.length === 0) return;

    const allocations = await this.prisma.awardAllocation.findMany({
      where: { rfqId, deletedAt: null },
      select: {
        rfqItemId: true,
        awardedQuantity: true,
        outcomeStatus: true,
        supplierOrgId: true,
      },
    });
    if (allocations.length === 0) return;

    const allTerminal = allocations.every(
      (a) =>
        a.outcomeStatus === AwardOutcomeStatus.DELIVERED ||
        a.outcomeStatus === AwardOutcomeStatus.CLOSED,
    );
    if (!allTerminal) return;

    const sumByItem = new Map<string, number>();
    for (const a of allocations) {
      sumByItem.set(
        a.rfqItemId,
        (sumByItem.get(a.rfqItemId) ?? 0) + a.awardedQuantity,
      );
    }
    const allQtySatisfied = rfq.items.every(
      (item) => (sumByItem.get(item.id) ?? 0) >= item.quantity,
    );
    if (!allQtySatisfied) return;

    await this.prisma.$transaction(async (tx) => {
      // Re-check status under lock to avoid double-close race.
      await tx.$queryRaw`SELECT id FROM rfqs WHERE id = ${rfqId} FOR UPDATE`;
      const fresh = await tx.rfq.findUnique({
        where: { id: rfqId },
        select: { status: true },
      });
      if (!fresh || !RFQ_AUTO_CLOSEABLE_STATUSES.includes(fresh.status)) return;
      await tx.rfq.update({
        where: { id: rfqId },
        data: { status: RfqStatus.CLOSED },
      });
      await this.auditRepo.record(
        {
          action: AuditAction.UPDATE,
          entity: 'Rfq',
          entityId: rfqId,
          organizationId: rfq.organizationId,
          userId: actor.id,
          changes: {
            status: RfqStatus.CLOSED,
            autoClosed: true,
            type: rfq.type,
          },
        },
        tx,
      );
    });

    // Verify we actually closed (transaction may have early-returned on race).
    const closed = await this.prisma.rfq.findUnique({
      where: { id: rfqId },
      select: { status: true },
    });
    if (closed?.status !== RfqStatus.CLOSED) return;

    this.logger.log(
      `RFQ auto-closed (all qty satisfied): ${rfq.rfqNumber} (${rfqId})`,
    );

    // Best-effort side-effects — mirror RfqService.close() notifications/activity.
    try {
      const awardedSupplierOrgIds = [
        ...new Set(allocations.map((a) => a.supplierOrgId).filter(Boolean)),
      ] as string[];
      const closedData = {
        rfqId,
        rfqNumber: rfq.rfqNumber,
        rfqTitle: rfq.title,
        actorOrgName: actor.organization?.name,
        actorOrgId: actor.organizationId ?? undefined,
        actorOrgLogo: actor.organization?.logoUrl ?? null,
        forced: false,
      };
      if (this.notifications) {
        await Promise.all(
          awardedSupplierOrgIds.map((supplierOrgId) =>
            this.notifications!.notifyProcurementClosed(
              supplierOrgId,
              closedData,
            ),
          ),
        );

        if (this.invitationRepo) {
          const invited = await this.invitationRepo.findForRfq(rfqId);
          const awarded = new Set(awardedSupplierOrgIds);
          const losingSupplierOrgIds = [
            ...new Set(invited.map((inv) => inv.supplierOrgId).filter(Boolean)),
          ].filter((sid) => !awarded.has(sid));
          await Promise.all(
            losingSupplierOrgIds.map((supplierOrgId) =>
              this.notifications!.notifyRfqFinalized(supplierOrgId, closedData),
            ),
          );
        }
      }

      if (this.activities)
        await this.activities.record({
          category: ActivityCategory.PROCUREMENT,
          action: ActivityAction.CLOSED,
          title: `Procurement auto-closed: ${rfq.rfqNumber}`,
          message: `${rfq.rfqNumber} auto-closed — all items delivered`,
          organizationId: rfq.organizationId,
          actor,
          data: { rfqId, rfqNumber: rfq.rfqNumber, autoClosed: true },
          entityType: 'rfq',
          entityId: rfqId,
        });
    } catch (notifyErr) {
      this.logger.warn(
        `Auto-close side-effects failed for rfq=${rfqId}: ${(notifyErr as Error).message}`,
      );
    }
  }
}
