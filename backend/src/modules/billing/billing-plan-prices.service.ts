import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, PlanPriceStatus } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { AuditLogRepository } from '@/repositories';
import { raise } from '@/common/errors/app-errors';
import { isUniqueViolation } from '@/common/errors/prisma-errors';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BILLING_ENTITIES } from './billing.constants';
import { toPlanPriceResponse } from './billing.serializers';
import { recordBillingAudit } from './billing.utils';
import { BillingProviderSyncService } from './billing-provider-sync.service';
import type { CreatePlanPriceDto } from './dto/create-plan-price.dto';
import type { UpdatePlanPriceDto } from './dto/update-plan-price.dto';

const PRICE_INCLUDE = {
  provider: { select: { id: true, name: true, providerKey: true } },
} as const;

@Injectable()
export class BillingPlanPricesService {
  private readonly logger = new Logger(BillingPlanPricesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditRepo: AuditLogRepository,
    private readonly syncService: BillingProviderSyncService,
  ) {}

  async list(planId: string) {
    await this.requirePlan(planId);
    const prices = await this.prisma.planPrice.findMany({
      where: { planId },
      include: PRICE_INCLUDE,
      orderBy: [{ billingInterval: 'asc' }, { amount: 'asc' }],
    });
    return prices.map(toPlanPriceResponse);
  }

  async create(
    planId: string,
    user: AuthenticatedUser,
    dto: CreatePlanPriceDto,
  ) {
    await this.requirePlan(planId);
    await this.requireProvider(dto.providerId);

    try {
      const price = await this.prisma.$transaction(
        async (tx) => {
          const created = await tx.planPrice.create({
            data: {
              planId,
              providerId: dto.providerId,
              currency: dto.currency,
              amount: dto.amount,
              billingInterval: dto.billingInterval,
              billingIntervalCount: 1,
              status: dto.status,
            },
            include: PRICE_INCLUDE,
          });

          // Hard-fail: sync the price to the provider inside the same
          // transaction. Any provider failure rolls back the local create.
          await this.syncService.syncPlanPrice(created.id, tx);

          return created;
        },
        { maxWait: 10_000, timeout: 30_000 },
      );

      await recordBillingAudit(
        this.auditRepo,
        user,
        AuditAction.CREATE,
        BILLING_ENTITIES.PLAN_PRICE,
        price.id,
        {
          planId,
          providerId: dto.providerId,
          currency: dto.currency,
          amount: dto.amount,
        },
      );

      const synced = await this.prisma.planPrice.findUnique({
        where: { id: price.id },
        include: PRICE_INCLUDE,
      });
      this.logger.log(`Plan price created: plan=${planId} ${dto.currency}`);
      return toPlanPriceResponse(synced ?? price);
    } catch (err) {
      if (isUniqueViolation(err)) raise('DUPLICATE_PROVIDER_MAPPING');
      throw err;
    }
  }

  async update(
    planId: string,
    priceId: string,
    user: AuthenticatedUser,
    dto: UpdatePlanPriceDto,
  ) {
    const existing = await this.getPriceInPlan(planId, priceId);
    if (existing.status === PlanPriceStatus.ARCHIVED) raise('PRICE_ARCHIVED');

    const providerId = dto.providerId ?? existing.providerId;
    await this.requireProvider(providerId);

    const changes: Record<string, unknown> = {};
    if (dto.status !== undefined && dto.status !== existing.status) {
      changes.status = { from: existing.status, to: dto.status };
    }

    try {
      const price = await this.prisma.$transaction(
        async (tx) => {
          const updated = await tx.planPrice.update({
            where: { id: priceId },
            data: {
              ...(dto.providerId !== undefined && { providerId }),
              ...(dto.currency !== undefined && { currency: dto.currency }),
              ...(dto.amount !== undefined && { amount: dto.amount }),
              ...(dto.billingInterval !== undefined && {
                billingInterval: dto.billingInterval,
              }),
              // billingIntervalCount is forced to 1 — every-N is not supported
              ...(dto.billingInterval !== undefined && {
                billingIntervalCount: 1,
              }),
              ...(dto.status !== undefined && { status: dto.status }),
            },
            include: PRICE_INCLUDE,
          });

          // Hard-fail: re-sync the price to the provider inside the same
          // transaction. Amount/currency/billing changes replace the provider
          // price; any provider failure rolls back the local edit so local
          // state never drifts from the provider.
          await this.syncService.syncPlanPrice(priceId, tx);

          return updated;
        },
        { maxWait: 10_000, timeout: 30_000 },
      );

      await recordBillingAudit(
        this.auditRepo,
        user,
        AuditAction.UPDATE,
        BILLING_ENTITIES.PLAN_PRICE,
        priceId,
        changes,
      );

      const synced = await this.prisma.planPrice.findUnique({
        where: { id: priceId },
        include: PRICE_INCLUDE,
      });
      this.logger.log(`Plan price updated: price=${priceId}`);
      return toPlanPriceResponse(synced ?? price);
    } catch (err) {
      if (isUniqueViolation(err)) raise('DUPLICATE_PROVIDER_MAPPING');
      throw err;
    }
  }

  /** DELETE verb — archived (soft), never a hard delete. */
  async archive(planId: string, priceId: string, user: AuthenticatedUser) {
    const existing = await this.getPriceInPlan(planId, priceId);

    const price = await this.prisma.planPrice.update({
      where: { id: priceId },
      data: { status: PlanPriceStatus.ARCHIVED },
      include: PRICE_INCLUDE,
    });

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.UPDATE,
      BILLING_ENTITIES.PLAN_PRICE,
      priceId,
      { status: { from: existing.status, to: PlanPriceStatus.ARCHIVED } },
    );

    this.logger.log(`Plan price archived: price=${priceId}`);
    return toPlanPriceResponse(price);
  }

  private async requirePlan(planId: string): Promise<void> {
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) raise('PLAN_NOT_FOUND');
  }

  private async requireProvider(providerId: string): Promise<void> {
    const provider = await this.prisma.billingProvider.findUnique({
      where: { id: providerId },
    });
    if (!provider) raise('PROVIDER_NOT_FOUND');
  }

  private async getPriceInPlan(planId: string, priceId: string) {
    const price = await this.prisma.planPrice.findFirst({
      where: { id: priceId, planId },
      include: PRICE_INCLUDE,
    });
    if (!price) raise('PRICE_NOT_FOUND');
    return price;
  }
}
