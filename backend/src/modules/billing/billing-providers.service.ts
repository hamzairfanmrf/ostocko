import { Injectable, Logger } from '@nestjs/common';
import { AuditAction, BillingProviderStatus, Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { AuditLogRepository } from '@/repositories';
import { raise } from '@/common/errors/app-errors';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BILLING_ENTITIES } from './billing.constants';
import { toProviderResponse } from './billing.serializers';
import { recordBillingAudit } from './billing.utils';
import { ProviderRegistryService } from './providers/provider-registry.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import type { UpdateProviderDto } from './dto/update-provider.dto';

@Injectable()
export class BillingProvidersService {
  private readonly logger = new Logger(BillingProvidersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditRepo: AuditLogRepository,
    private readonly registry: ProviderRegistryService,
    private readonly settingsCache: SettingsCacheService,
  ) {}

  async list() {
    const providers = await this.prisma.billingProvider.findMany({
      orderBy: [
        { isDefault: 'desc' },
        { providerKey: 'asc' },
        { environment: 'asc' },
      ],
    });
    return providers.map((provider) => this.toResponse(provider));
  }

  async get(id: string) {
    const provider = await this.prisma.billingProvider.findUnique({
      where: { id },
    });
    if (!provider) raise('PROVIDER_NOT_FOUND');
    return this.toResponse(provider);
  }

  private toResponse(provider: {
    id: string;
    name: string;
    description: string | null;
    providerKey: string;
    environment: string;
    status: string;
    isDefault: boolean;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const implementation = this.registry.resolve(provider.providerKey);
    const configured =
      implementation?.isConfigured({ environment: provider.environment }) ??
      false;
    return toProviderResponse(provider, configured);
  }

  async update(id: string, user: AuthenticatedUser, dto: UpdateProviderDto) {
    const existing = await this.prisma.billingProvider.findUnique({
      where: { id },
    });
    if (!existing) raise('PROVIDER_NOT_FOUND');

    const nextProviderKey = dto.providerKey ?? existing.providerKey;
    const nextEnvironment = dto.environment ?? existing.environment;
    const nextStatus = dto.status ?? existing.status;
    const nextDefault = dto.isDefault ?? existing.isDefault;

    if (
      nextProviderKey !== existing.providerKey &&
      !this.registry.isKnown(nextProviderKey)
    ) {
      raise('UNSUPPORTED_PROVIDER_KEY');
    }

    if (
      (nextProviderKey !== existing.providerKey ||
        nextEnvironment !== existing.environment) &&
      (await this.prisma.billingProvider.findUnique({
        where: {
          providerKey_environment: {
            providerKey: nextProviderKey,
            environment: nextEnvironment,
          },
        },
      }))
    ) {
      raise('PROVIDER_KEY_EXISTS');
    }

    if (existing.isDefault && nextStatus === BillingProviderStatus.INACTIVE) {
      raise('DEFAULT_PROVIDER_DISABLED');
    }
    if (existing.isDefault && dto.isDefault === false) {
      raise('DEFAULT_PROVIDER_REQUIRED');
    }
    if (nextDefault && nextStatus === BillingProviderStatus.INACTIVE) {
      raise('INACTIVE_DEFAULT_PROVIDER');
    }

    const changes: Record<string, unknown> = {};
    for (const key of [
      'name',
      'description',
      'status',
      'isDefault',
      'providerKey',
      'environment',
    ] as const) {
      if (key in dto && dto[key] !== existing[key]) {
        changes[key] = { from: existing[key], to: dto[key] };
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const record = await tx.billingProvider.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.status !== undefined && { status: dto.status }),
          ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
          ...(dto.providerKey !== undefined && {
            providerKey: dto.providerKey,
          }),
          ...(dto.environment !== undefined && {
            environment: dto.environment,
          }),
        },
      });
      if (nextDefault) {
        await this.unsetOthersDefault(tx, id);
      }
      return record;
    });

    await recordBillingAudit(
      this.auditRepo,
      user,
      AuditAction.UPDATE,
      BILLING_ENTITIES.PROVIDER,
      id,
      changes,
    );

    this.logger.log(
      `Billing provider updated: ${nextProviderKey}/${nextEnvironment}`,
    );
    return this.toResponse(updated);
  }

  /** Keep at most one default provider; clear the flag on the others. */
  private unsetOthersDefault(
    tx: Prisma.TransactionClient,
    keepId: string,
  ): Promise<Prisma.BatchPayload> {
    return tx.billingProvider.updateMany({
      where: { id: { not: keepId } },
      data: { isDefault: false },
    });
  }

  // ── Global app mode (sandbox / live) ─────────────────────────────────────

  /**
   * Current global billing app mode ("sandbox" | "production"). Living in the
   * platform settings, it decides which provider environment the app routes
   * subscription/checkout operations through.
   */
  async currentMode(): Promise<'sandbox' | 'production'> {
    const settings = await this.settingsCache.getSettings();
    return settings.billingMode === 'production' ? 'production' : 'sandbox';
  }

  /**
   * Resolves the active billing provider for the current app mode: the ACTIVE
   * provider whose `environment` matches the mode, falling back to the ACTIVE
   * default provider when no environment-specific row exists.
   */
  async resolveForMode(mode?: 'sandbox' | 'production') {
    const activeMode = mode ?? (await this.currentMode());
    const provider = await this.prisma.billingProvider.findFirst({
      where: { environment: activeMode, status: BillingProviderStatus.ACTIVE },
      orderBy: [{ isDefault: 'desc' }, { providerKey: 'asc' }],
    });
    if (provider) return provider;

    const fallback = await this.prisma.billingProvider.findFirst({
      where: { status: BillingProviderStatus.ACTIVE },
      orderBy: [{ isDefault: 'desc' }, { providerKey: 'asc' }],
    });
    if (!fallback) raise('PROVIDER_NOT_FOUND');
    return fallback;
  }

  /** App-mode status for the billing admin: the active mode + provider it selects. */
  async getAppModeStatus() {
    const mode = await this.currentMode();
    const provider = await this.resolveForMode(mode);
    return { mode, provider: this.toResponse(provider) };
  }
}
