import { Injectable } from '@nestjs/common';
import {
  BillingProviderStatus,
  PlanPriceStatus,
  PlanStatus,
  Prisma,
  ProviderSyncStatus,
} from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import { isUniqueViolation } from '@/common/errors/prisma-errors';
import { ProviderRegistryService } from './providers/provider-registry.service';
import type {
  BillingProvider,
  ProviderConfiguration,
} from './providers/billing-provider.abstract';
import { ProviderSyncException } from './providers/provider.errors';
import { toPlanResponse, toPlanPriceResponse } from './billing.serializers';

/** A Prisma client — either the service default or an interactive transaction. */
type DbClient = PrismaService | Prisma.TransactionClient;

interface SyncContext {
  plan: {
    id: string;
    name: string;
    description: string | null;
    organizationType: string;
    status: string;
  };
  providerRow: {
    id: string;
    status: string;
    configuration: unknown;
  };
  provider: BillingProvider;
  configuration?: ProviderConfiguration;
}

type PlanProviderRow = {
  id: string;
  providerProductId: string | null;
  syncStatus: string;
};

/**
 * Orchestrates the plan → provider (product/price) sync.
 *
 * Guarantees:
 *   - idempotent: re-syncing an already-synced entity is a no-op unless the
 *     local price changed (then it replaces the provider price, archives the
 *     old one and keeps PlanPriceHistory).
 *   - recovery: a lost local mapping after a successful provider create is
 *     reconciled via the provider's `findProductByExternalId` /
 *     `findPriceByExternalId` instead of creating a duplicate.
 *   - state: every entity carries syncStatus/lastSyncedAt/lastSyncError, so
 *     FAILED rows are visible and re-triggerable through the manual sync
 *     endpoints.
 *
 * Every public method accepts an optional `db` client. Pass a
 * Prisma.TransactionClient to run the sync inside the caller's transaction
 * (hard-fail create flows that roll back on provider failure); omit it to run
 * on the default client (manual sync endpoints). Provider errors are
 * normalized to ProviderSyncException and rethrown — the caller decides
 * whether to surface or roll back.
 */
@Injectable()
export class BillingProviderSyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProviderRegistryService,
  ) {}

  /** Full plan sync: product + every non-archived price on the provider. */
  async syncPlan(
    planId: string,
    providerId: string,
    db: DbClient = this.prisma,
  ) {
    const ctx = await this.loadSyncContext(db, planId, providerId);
    const mapping = await this.ensureMapping(db, planId, providerId);

    const providerProductId = await this.syncPlanProduct(ctx, mapping, db);

    const prices = await db.planPrice.findMany({
      where: {
        planId,
        providerId,
        status: { not: PlanPriceStatus.ARCHIVED },
      },
      orderBy: { amount: 'asc' },
    });

    let firstError: Error | null = null;
    for (const price of prices) {
      try {
        await this.syncPrice(ctx, price, providerProductId, db);
      } catch (err) {
        firstError ??= toError(err);
      }
    }
    if (firstError) throw firstError;

    return this.getPlanResponse(db, planId);
  }

  /**
   * Force clear all provider IDs for a plan and re-sync from scratch.
   * Useful when restoring from backup or when provider IDs are stale/invalid.
   */
  async resyncPlanFromScratch(
    planId: string,
    providerId: string,
    db: DbClient = this.prisma,
  ) {
    // Clear all provider IDs
    await db.planProvider.updateMany({
      where: { planId, providerId },
      data: {
        providerProductId: null,
        syncStatus: ProviderSyncStatus.NOT_SYNCED,
        lastSyncError: null,
      },
    });

    await db.planPrice.updateMany({
      where: { planId, providerId },
      data: {
        providerPriceId: null,
        syncStatus: ProviderSyncStatus.NOT_SYNCED,
        lastSyncError: null,
      },
    });

    // Now sync normally - it will reconcile via externalId or create new
    return this.syncPlan(planId, providerId, db);
  }

  /**
   * Refreshes the provider product name/description for a plan. Called after
   * a plan edit or on reactivation so Paddle never keeps stale first-created
   * data. Frozen for inactive plans: loadSyncContext blocks INACTIVE/ARCHIVED,
   * so this only runs when the plan is ACTIVE (or just became ACTIVE).
   */
  async syncPlanProductMetadata(
    planId: string,
    db: DbClient = this.prisma,
  ): Promise<void> {
    const mappings = await db.planProvider.findMany({
      where: { planId },
    });
    for (const mapping of mappings) {
      await this.syncPlanProduct(
        await this.loadSyncContext(db, planId, mapping.providerId),
        mapping,
        db,
      );
    }
  }

  /** Manual sync of a single plan price (also used by plan sync internals). */
  async syncPlanPrice(priceId: string, db: DbClient = this.prisma) {
    const price = await db.planPrice.findUnique({
      where: { id: priceId },
    });
    if (!price) raise('PRICE_NOT_FOUND');
    if (price.status === PlanPriceStatus.ARCHIVED) raise('PRICE_ARCHIVED');

    const ctx = await this.loadSyncContext(db, price.planId, price.providerId);
    const mapping = await this.ensureMapping(
      db,
      price.planId,
      price.providerId,
    );
    const providerProductId = await this.syncPlanProduct(ctx, mapping, db);
    await this.syncPrice(ctx, price, providerProductId, db);

    return this.getPriceResponse(db, priceId);
  }

  /**
   * Ensures the provider product exists for the plan mapping and keeps its
   * name/description in sync. Owns the mapping's sync state.
   */
  private async syncPlanProduct(
    ctx: SyncContext,
    mapping: PlanProviderRow,
    db: DbClient,
  ): Promise<string> {
    if (mapping.syncStatus === ProviderSyncStatus.SYNCING) {
      raise('PROVIDER_SYNC_IN_PROGRESS');
    }
    await db.planProvider.update({
      where: { id: mapping.id },
      data: { syncStatus: ProviderSyncStatus.SYNCING },
    });

    try {
      const providerProductId = await this.ensureProduct(ctx, mapping);
      await db.planProvider.update({
        where: { id: mapping.id },
        data: {
          providerProductId,
          syncStatus: ProviderSyncStatus.SYNCED,
          lastSyncedAt: new Date(),
          lastSyncError: null,
        },
      });
      return providerProductId;
    } catch (err) {
      await db.planProvider.update({
        where: { id: mapping.id },
        data: {
          syncStatus: ProviderSyncStatus.FAILED,
          lastSyncError: toSyncError(err),
        },
      });
      throw err;
    }
  }

  /** Ensures the provider price for a PlanPrice. Owns the price's sync state. */
  private async syncPrice(
    ctx: SyncContext,
    price: {
      id: string;
      providerId: string;
      providerPriceId: string | null;
      currency: string;
      amount: number;
      billingInterval: string;
      billingIntervalCount: number;
      syncStatus: string;
    },
    providerProductId: string,
    db: DbClient,
  ): Promise<void> {
    if (price.syncStatus === ProviderSyncStatus.SYNCING) {
      raise('PROVIDER_SYNC_IN_PROGRESS');
    }
    await db.planPrice.update({
      where: { id: price.id },
      data: { syncStatus: ProviderSyncStatus.SYNCING },
    });

    try {
      await this.ensurePrice(ctx, price, providerProductId, db);
      await db.planPrice.update({
        where: { id: price.id },
        data: {
          syncStatus: ProviderSyncStatus.SYNCED,
          lastSyncedAt: new Date(),
          lastSyncError: null,
        },
      });
    } catch (err) {
      await db.planPrice.update({
        where: { id: price.id },
        data: {
          syncStatus: ProviderSyncStatus.FAILED,
          lastSyncError: toSyncError(err),
        },
      });
      throw err;
    }
  }

  /**
   * Idempotent product create/update. Prefers the stored mapping, then
   * reconciliation by external id, then a fresh create.
   */
  private async ensureProduct(
    ctx: SyncContext,
    mapping: PlanProviderRow,
  ): Promise<string> {
    const { provider, configuration } = ctx;
    let providerProductId = mapping.providerProductId;

    if (!providerProductId && provider.findProductByExternalId) {
      const found = await provider.findProductByExternalId(
        ctx.plan.id,
        configuration,
      );
      if (found) providerProductId = found.providerProductId;
    }

    if (!providerProductId) {
      const created = await provider.createProduct(
        {
          name: ctx.plan.name,
          description: ctx.plan.description ?? undefined,
          organizationType: ctx.plan.organizationType,
          externalId: ctx.plan.id,
        },
        configuration,
      );
      return created.providerProductId;
    }

    await provider.updateProduct(
      providerProductId,
      {
        name: ctx.plan.name,
        description: ctx.plan.description ?? undefined,
      },
      configuration,
    );
    return providerProductId;
  }

  /**
   * Idempotent price create/update. A changed amount/currency/billing cycle is
   * replaced (new Paddle price, old archived, history preserved) because Paddle
   * prices are immutable on those fields. An archived/missing provider price is
   * also replaced. A cosmetic match is a no-op.
   */
  private async ensurePrice(
    ctx: SyncContext,
    price: {
      id: string;
      providerId: string;
      providerPriceId: string | null;
      currency: string;
      amount: number;
      billingInterval: string;
      billingIntervalCount: number;
    },
    providerProductId: string,
    db: DbClient,
  ): Promise<void> {
    const { provider, configuration } = ctx;

    let providerPriceId = price.providerPriceId;
    let snapshot = providerPriceId
      ? await provider.getPrice(providerPriceId, configuration)
      : null;

    if (!providerPriceId && provider.findPriceByExternalId) {
      const found = await provider.findPriceByExternalId(
        providerProductId,
        price.id,
        configuration,
      );
      if (found) {
        snapshot = found;
        providerPriceId = found.providerPriceId;
      }
    }

    const priceInput = {
      providerProductId,
      currency: price.currency,
      amount: price.amount,
      billingInterval: price.billingInterval,
      billingIntervalCount: price.billingIntervalCount,
      description: `${ctx.plan.name} — ${(price.amount / 100).toFixed(2)} ${price.currency}`,
      externalId: price.id,
    };

    if (providerPriceId && snapshot) {
      const matches =
        snapshot.status === 'active' &&
        snapshot.currency === price.currency &&
        snapshot.amount === price.amount &&
        snapshot.billingInterval === price.billingInterval &&
        snapshot.billingIntervalCount === price.billingIntervalCount;

      if (matches) {
        await db.planPrice.update({
          where: { id: price.id },
          data: { providerPriceId },
        });
        return;
      }

      if (snapshot.status === 'active') {
        await provider.archivePrice(providerPriceId, configuration);
      }
      await this.writePriceHistory(db, price, providerPriceId, 'replaced');
      const created = await provider.createPrice(priceInput, configuration);
      await db.planPrice.update({
        where: { id: price.id },
        data: { providerPriceId: created.providerPriceId },
      });
      return;
    }

    // Missing mapping or provider object gone → fresh create.
    const created = await provider.createPrice(priceInput, configuration);
    await db.planPrice.update({
      where: { id: price.id },
      data: { providerPriceId: created.providerPriceId },
    });
  }

  private async writePriceHistory(
    db: DbClient,
    price: {
      id: string;
      providerId: string;
      currency: string;
      amount: number;
      billingInterval: string;
      billingIntervalCount: number;
    },
    oldProviderPriceId: string,
    reason: string,
  ): Promise<void> {
    await db.planPriceHistory.create({
      data: {
        planPriceId: price.id,
        providerId: price.providerId,
        providerPriceId: oldProviderPriceId,
        currency: price.currency,
        amount: price.amount,
        billingInterval: price.billingInterval as never,
        billingIntervalCount: price.billingIntervalCount,
        reason,
      },
    });
  }

  private async ensureMapping(
    db: DbClient,
    planId: string,
    providerId: string,
  ): Promise<PlanProviderRow> {
    const existing = await db.planProvider.findUnique({
      where: { planId_providerId: { planId, providerId } },
    });
    if (existing) return existing;
    try {
      return await db.planProvider.create({
        data: { planId, providerId },
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        const row = await db.planProvider.findUnique({
          where: { planId_providerId: { planId, providerId } },
        });
        if (row) return row;
      }
      throw err;
    }
  }

  private async loadSyncContext(
    db: DbClient,
    planId: string,
    providerId: string,
  ): Promise<SyncContext> {
    const [plan, providerRow] = await Promise.all([
      db.plan.findUnique({ where: { id: planId } }),
      db.billingProvider.findUnique({ where: { id: providerId } }),
    ]);
    if (!plan) raise('PLAN_NOT_FOUND');
    if (!providerRow) raise('PROVIDER_NOT_FOUND');
    if (providerRow.status !== BillingProviderStatus.ACTIVE) {
      raise('PROVIDER_INACTIVE');
    }
    if (plan.status === PlanStatus.ARCHIVED) raise('PLAN_ARCHIVED');
    if (plan.status === PlanStatus.INACTIVE) raise('PLAN_INACTIVE');

    const provider = this.registry.resolve(providerRow.providerKey);
    if (!provider) raise('UNSUPPORTED_PROVIDER_KEY');
    if (!provider.capabilities.products || !provider.capabilities.prices) {
      raise('PROVIDER_CAPABILITY_MISSING');
    }
    const stored = (providerRow.configuration ?? {}) as Record<string, unknown>;
    const configuration: ProviderConfiguration = {
      ...stored,
      environment: providerRow.environment,
    };
    if (!provider.isConfigured(configuration)) raise('PROVIDER_NOT_CONFIGURED');
    return {
      plan: {
        id: plan.id,
        name: plan.name,
        description: plan.description,
        organizationType: plan.organizationType,
        status: plan.status,
      },
      providerRow: {
        id: providerRow.id,
        status: providerRow.status,
        configuration,
      },
      provider,
      configuration,
    };
  }

  private async getPlanResponse(db: DbClient, planId: string) {
    const plan = await db.plan.findUnique({
      where: { id: planId },
      include: PLAN_SYNC_INCLUDE,
    });
    if (!plan) raise('PLAN_NOT_FOUND');
    return toPlanResponse(plan);
  }

  private async getPriceResponse(db: DbClient, priceId: string) {
    const price = await db.planPrice.findUnique({
      where: { id: priceId },
      include: PRICE_SYNC_INCLUDE,
    });
    if (!price) raise('PRICE_NOT_FOUND');
    return toPlanPriceResponse(price);
  }
}

const PLAN_SYNC_INCLUDE = {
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

const PRICE_SYNC_INCLUDE = {
  provider: { select: { id: true, name: true, providerKey: true } },
} as const;

function toSyncError(err: unknown): string {
  if (err instanceof ProviderSyncException)
    return `${err.kind}: ${err.message}`;
  if (err instanceof Error) return err.message;
  return 'Unknown sync error';
}

function toError(err: unknown): Error {
  if (err instanceof Error) return err;
  return new Error(toSyncError(err));
}
