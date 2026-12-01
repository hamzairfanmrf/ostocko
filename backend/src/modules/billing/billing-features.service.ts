import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { AuditLogRepository } from '@/repositories';
import { raise } from '@/common/errors/app-errors';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BILLING_ENTITIES } from './billing.constants';
import {
  toFeatureResponse,
  toPlanFeatureResponse,
} from './billing.serializers';
import { recordBillingAudit } from './billing.utils';
import type { UpdatePlanFeaturesDto } from './dto/update-plan-features.dto';
import type { UpdateFeatureDto } from './dto/update-feature.dto';

const PLAN_FEATURE_INCLUDE = {
  feature: { select: { id: true, key: true, name: true, supportsLimit: true } },
} as const;

@Injectable()
export class BillingFeaturesService {
  private readonly logger = new Logger(BillingFeaturesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditRepo: AuditLogRepository,
  ) {}

  // ── Backend-owned feature registry (read-only for admins) ──────────────

  async listFeatures() {
    const features = await this.prisma.feature.findMany({
      orderBy: { key: 'asc' },
    });
    return features.map(toFeatureResponse);
  }

  async getFeature(id: string) {
    const feature = await this.prisma.feature.findUnique({ where: { id } });
    if (!feature) raise('FEATURE_NOT_FOUND');
    return toFeatureResponse(feature);
  }

  async updateFeature(
    id: string,
    user: AuthenticatedUser,
    dto: UpdateFeatureDto,
  ) {
    const existing = await this.prisma.feature.findUnique({ where: { id } });
    if (!existing) raise('FEATURE_NOT_FOUND');

    const changes: Record<string, unknown> = {};
    for (const key of [
      'name',
      'description',
      'status',
      'supportsLimit',
    ] as const) {
      const dtoValue = dto[key];
      if (dtoValue !== undefined && dtoValue !== existing[key]) {
        changes[key] = { from: existing[key], to: dtoValue };
      }
    }

    const updated = await this.prisma.feature.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.supportsLimit !== undefined && {
          supportsLimit: dto.supportsLimit,
        }),
      },
    });

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.UPDATE,
      BILLING_ENTITIES.FEATURE,
      updated.id,
      changes,
    );

    this.logger.log(`Feature updated: ${updated.key}`);
    return toFeatureResponse(updated);
  }

  // ── Plan-level feature configuration ────────────────────────────────────

  async listPlanFeatures(planId: string) {
    await this.requirePlan(planId);
    const rows = await this.prisma.planFeature.findMany({
      where: { planId },
      include: PLAN_FEATURE_INCLUDE,
      orderBy: [{ feature: { key: 'asc' } }],
    });
    return rows.map((row) => toPlanFeatureResponse(row as never));
  }

  /** Bulk replace (PUT). The payload redefines the plan's feature set. */
  async replacePlanFeatures(
    planId: string,
    user: AuthenticatedUser,
    dto: UpdatePlanFeaturesDto,
  ) {
    await this.requirePlan(planId);

    // Batch-load the referenced backend features.
    const featureIds = [...new Set(dto.features.map((f) => f.featureId))];
    const features = await this.prisma.feature.findMany({
      where: { id: { in: featureIds } },
    });
    if (featureIds.length !== features.length) raise('FEATURE_NOT_FOUND');

    const rows: Prisma.PlanFeatureCreateManyInput[] = dto.features.map(
      (item) => ({
        planId,
        featureId: item.featureId,
        limit: item.limit ?? null,
      }),
    );

    await this.prisma.$transaction([
      this.prisma.planFeature.deleteMany({ where: { planId } }),
      this.prisma.planFeature.createMany({ data: rows }),
    ]);

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.UPDATE,
      BILLING_ENTITIES.PLAN_FEATURE,
      planId,
      { featureIds: rows.map((r) => r.featureId) },
    );

    this.logger.log(
      `Plan features replaced: plan=${planId} count=${rows.length}`,
    );
    return this.listPlanFeatures(planId);
  }

  private async requirePlan(planId: string): Promise<void> {
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) raise('PLAN_NOT_FOUND');
  }
}
