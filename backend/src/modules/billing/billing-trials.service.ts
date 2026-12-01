import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, PlanTrialStatus } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { AuditLogRepository } from '@/repositories';
import { raise } from '@/common/errors/app-errors';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BILLING_ENTITIES } from './billing.constants';
import { toPlanTrialResponse } from './billing.serializers';
import { recordBillingAudit } from './billing.utils';
import type { CreatePlanTrialDto } from './dto/create-plan-trial.dto';
import type { UpdatePlanTrialDto } from './dto/update-plan-trial.dto';

@Injectable()
export class BillingTrialsService {
  private readonly logger = new Logger(BillingTrialsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditRepo: AuditLogRepository,
  ) {}

  async list(planId: string) {
    await this.requirePlan(planId);
    const trials = await this.prisma.planTrial.findMany({
      where: { planId },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    });
    return trials.map(toPlanTrialResponse);
  }

  async create(
    planId: string,
    user: AuthenticatedUser,
    dto: CreatePlanTrialDto,
  ) {
    await this.requirePlan(planId);

    const trial = await this.prisma.planTrial.create({
      data: {
        planId,
        name: dto.name,
        duration: dto.duration,
        durationUnit: dto.durationUnit,
        status: dto.status,
        priority: dto.priority ?? 0,
      },
    });

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.CREATE,
      BILLING_ENTITIES.PLAN_TRIAL,
      trial.id,
      {
        planId,
        name: trial.name,
        duration: trial.duration,
        durationUnit: trial.durationUnit,
      },
    );

    this.logger.log(`Plan trial created: plan=${planId} trial=${trial.id}`);
    return toPlanTrialResponse(trial);
  }

  async update(
    planId: string,
    trialId: string,
    user: AuthenticatedUser,
    dto: UpdatePlanTrialDto,
  ) {
    const existing = await this.getTrialInPlan(planId, trialId);

    const changes: Record<string, unknown> = {};
    if (dto.status !== undefined && dto.status !== existing.status) {
      changes.status = { from: existing.status, to: dto.status };
    }

    const trial = await this.prisma.planTrial.update({
      where: { id: trialId },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.duration !== undefined && { duration: dto.duration }),
        ...(dto.durationUnit !== undefined && {
          durationUnit: dto.durationUnit,
        }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.priority !== undefined && { priority: dto.priority }),
      },
    });

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.UPDATE,
      BILLING_ENTITIES.PLAN_TRIAL,
      trialId,
      changes,
    );

    this.logger.log(`Plan trial updated: trial=${trialId}`);
    return toPlanTrialResponse(trial);
  }

  /** DELETE verb — deactivated (soft), never a hard delete. */
  async deactivate(planId: string, trialId: string, user: AuthenticatedUser) {
    const existing = await this.getTrialInPlan(planId, trialId);

    const trial = await this.prisma.planTrial.update({
      where: { id: trialId },
      data: { status: PlanTrialStatus.INACTIVE },
    });

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.UPDATE,
      BILLING_ENTITIES.PLAN_TRIAL,
      trialId,
      { status: { from: existing.status, to: PlanTrialStatus.INACTIVE } },
    );

    this.logger.log(`Plan trial deactivated: trial=${trialId}`);
    return toPlanTrialResponse(trial);
  }

  private async requirePlan(planId: string): Promise<void> {
    const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
    if (!plan) raise('PLAN_NOT_FOUND');
  }

  private async getTrialInPlan(planId: string, trialId: string) {
    const trial = await this.prisma.planTrial.findFirst({
      where: { id: trialId, planId },
    });
    if (!trial) raise('PLAN_TRIAL_NOT_FOUND');
    return trial;
  }
}
