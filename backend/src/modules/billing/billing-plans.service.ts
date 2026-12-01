import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { AuditLogRepository } from '@/repositories';
import { raise } from '@/common/errors/app-errors';
import {
  buildDateRangeFilter,
  buildPaginationParams,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BILLING_ENTITIES } from './billing.constants';
import { toPlanResponse } from './billing.serializers';
import { recordBillingAudit } from './billing.utils';
import { BillingProviderSyncService } from './billing-provider-sync.service';
import type { ListPlansQueryDto } from './dto/list-plans-query.dto';
import type { CreatePlanDto } from './dto/create-plan.dto';
import type { UpdatePlanDto } from './dto/update-plan.dto';
import { TrialDurationUnit } from '@db';

const ALLOWED_PLAN_SORT = new Set([
  'createdAt',
  'updatedAt',
  'name',
  'status',
  'organizationType',
  'displayOrder',
]);

const PLAN_DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

const DEFAULT_TRIAL_NAME = 'Default trial';

const PLAN_INCLUDE = {
  prices: {
    include: {
      provider: { select: { id: true, name: true, providerKey: true } },
    },
    orderBy: { amount: 'asc' as const },
  },
  providerMappings: {
    include: {
      provider: { select: { id: true, name: true, providerKey: true } },
    },
  },
} as const;

@Injectable()
export class BillingPlansService {
  private readonly logger = new Logger(BillingPlansService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditRepo: AuditLogRepository,
    private readonly syncService: BillingProviderSyncService,
  ) {}

  async list(query: ListPlansQueryDto) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_PLAN_SORT,
    );
    const where: Prisma.PlanWhereInput = {
      ...(buildDateRangeFilter(
        query.dateFrom,
        query.dateTo,
        resolveDateField(query.dateField, PLAN_DATE_FIELDS),
      ) ?? {}),
      ...(query.organizationType && {
        organizationType: query.organizationType,
      }),
      ...(query.status && { status: query.status }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.plan.findMany({
        where,
        orderBy,
        skip,
        take,
        include: PLAN_INCLUDE,
      }),
      this.prisma.plan.count({ where }),
    ]);

    return toPaginatedResult(
      rows.map((plan) => toPlanResponse(plan as never)),
      total,
      page,
      limit,
    );
  }

  async get(id: string) {
    const plan = await this.prisma.plan.findUnique({
      where: { id },
      include: PLAN_INCLUDE,
    });
    if (!plan) raise('PLAN_NOT_FOUND');
    return toPlanResponse(plan);
  }

  async create(user: AuthenticatedUser, dto: CreatePlanDto) {
    const providerIds = await this.resolveProviderIds(dto.providerIds ?? []);

    const plan = await this.prisma.$transaction(
      async (tx) => {
        const created = await tx.plan.create({
          data: {
            name: dto.name,
            description: dto.description ?? null,
            organizationType: dto.organizationType,
            status: dto.status,
            displayOrder: dto.displayOrder ?? 0,
            label: dto.label ?? null,
            allowTrial: dto.allowTrial ?? false,
            trialDuration: dto.allowTrial ? (dto.trialDuration ?? null) : null,
            trialDurationUnit: dto.allowTrial
              ? (dto.trialDurationUnit ?? null)
              : null,
          },
          include: PLAN_INCLUDE,
        });

        await this.syncDefaultTrial(tx, created.id, dto);

        if (providerIds.length > 0) {
          await tx.planProvider.createMany({
            data: providerIds.map((providerId) => ({
              planId: created.id,
              providerId,
            })),
            skipDuplicates: true,
          });

          // Hard-fail: sync to each provider inside the same transaction. Any
          // provider failure rolls back the entire plan create.
          for (const providerId of providerIds) {
            await this.syncService.syncPlan(created.id, providerId, tx);
          }
        }

        if (dto.features && dto.features.length > 0) {
          await tx.planFeature.createMany({
            data: dto.features.map((f) => ({
              planId: created.id,
              featureId: f.featureId,
              limit: f.limit,
            })),
          });
        }

        return created;
      },
      { maxWait: 10_000, timeout: 30_000 },
    );

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.CREATE,
      BILLING_ENTITIES.PLAN,
      plan.id,
      { name: plan.name, organizationType: plan.organizationType },
    );

    const fresh = await this.prisma.plan.findUnique({
      where: { id: plan.id },
      include: PLAN_INCLUDE,
    });
    this.logger.log(`Plan created: ${plan.name} (${plan.organizationType})`);
    return toPlanResponse(fresh ?? plan);
  }

  async update(id: string, user: AuthenticatedUser, dto: UpdatePlanDto) {
    const existing = await this.prisma.plan.findUnique({ where: { id } });
    if (!existing) raise('PLAN_NOT_FOUND');
    if (existing.status === 'ARCHIVED') raise('PLAN_ARCHIVED');

    const changes: Record<string, unknown> = {};
    if (dto.status !== undefined && dto.status !== existing.status) {
      changes.status = { from: existing.status, to: dto.status };
    }

    const plan = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.plan.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.organizationType !== undefined && {
            organizationType: dto.organizationType,
          }),
          ...(dto.status !== undefined && { status: dto.status }),
          ...(dto.displayOrder !== undefined && {
            displayOrder: dto.displayOrder,
          }),
          ...(dto.label !== undefined && { label: dto.label }),
          ...(dto.allowTrial !== undefined && {
            allowTrial: dto.allowTrial,
            ...(dto.allowTrial
              ? {
                  trialDuration: dto.trialDuration ?? null,
                  trialDurationUnit: dto.trialDurationUnit ?? null,
                }
              : { trialDuration: null, trialDurationUnit: null }),
          }),
        },
        include: PLAN_INCLUDE,
      });

      if (dto.allowTrial !== undefined) {
        await this.syncDefaultTrial(tx, id, dto);
      }

      // Push name/description to the provider when the plan is ACTIVE (or was
      // just reactivated) so Paddle never keeps stale first-created data.
      // Inactive/archived plans stay frozen — loadSyncContext blocks them.
      const becameOrIsActive =
        updated.status === 'ACTIVE' &&
        (dto.name !== undefined ||
          dto.description !== undefined ||
          (dto.status !== undefined && existing.status !== 'ACTIVE'));
      if (becameOrIsActive) {
        await this.syncService.syncPlanProductMetadata(id, tx);
      }

      return updated;
    });

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.UPDATE,
      BILLING_ENTITIES.PLAN,
      id,
      changes,
    );

    this.logger.log(`Plan updated: ${plan.name}`);
    return toPlanResponse(plan);
  }

  /**
   * Filters requested provider ids to ones that actually exist. Unknown ids are
   * ignored so plan creation never fails because of a stale provider reference.
   */
  private async resolveProviderIds(providerIds: string[]): Promise<string[]> {
    if (providerIds.length === 0) return [];
    const providers = await this.prisma.billingProvider.findMany({
      where: { id: { in: providerIds } },
      select: { id: true },
    });
    const found = new Set(providers.map((p) => p.id));
    return providerIds.filter((id) => found.has(id));
  }

  /**
   * Keeps the plan's default trial (priority 0) in sync with the trial fields.
   * When a trial is active on the plan, the default PlanTrial row is created or
   * refreshed. When the trial switch is turned off, the default trial is
   * deactivated (soft) — non-default trials are never touched here.
   */
  private async syncDefaultTrial(
    tx: Prisma.TransactionClient,
    planId: string,
    dto: {
      allowTrial?: boolean;
      trialDuration?: number | null;
      trialDurationUnit?: TrialDurationUnit | null;
    },
  ): Promise<void> {
    const allowed =
      dto.allowTrial === true &&
      typeof dto.trialDuration === 'number' &&
      dto.trialDuration >= 1 &&
      !!dto.trialDurationUnit;

    if (dto.allowTrial === true && !allowed) {
      raise('INVALID_TRIAL_DURATION');
    }

    const existing = await tx.planTrial.findFirst({
      where: { planId, priority: 0 },
    });

    if (allowed && existing) {
      await tx.planTrial.update({
        where: { id: existing.id },
        data: {
          name: DEFAULT_TRIAL_NAME,
          duration: dto.trialDuration as number,
          durationUnit: dto.trialDurationUnit as TrialDurationUnit,
          status: 'ACTIVE',
        },
      });
    } else if (allowed) {
      await tx.planTrial.create({
        data: {
          planId,
          name: DEFAULT_TRIAL_NAME,
          duration: dto.trialDuration as number,
          durationUnit: dto.trialDurationUnit as TrialDurationUnit,
          priority: 0,
          status: 'ACTIVE',
        },
      });
    } else if (existing) {
      await tx.planTrial.update({
        where: { id: existing.id },
        data: { status: 'INACTIVE' },
      });
    }
  }
}
