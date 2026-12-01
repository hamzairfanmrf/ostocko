import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import type { BillingCustomer } from '@db';
import type { ProviderConfiguration } from './providers/billing-provider.abstract';
import { ProviderRegistryService } from './providers/provider-registry.service';
import { BILLING_ENTITIES } from './billing.constants';

/**
 * Maps an organization onto a provider-side customer (Phase 3.1).
 *
 * One BillingCustomer row per (organization, provider). Creation never
 * duplicates a provider customer: when no local row exists we first try to
 * reconcile through the provider's custom_data (findCustomerByExternalId) and
 * only create the provider customer when the reconciliation misses.
 */
@Injectable()
export class BillingCustomersService {
  private readonly logger = new Logger(BillingCustomersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: ProviderRegistryService,
  ) {}

  /**
   * Returns the local mapping, creating it when missing. Resolves the provider
   * row itself, so callers only need the provider id.
   */
  async getOrCreateCustomer(
    organizationId: string,
    providerId: string,
  ): Promise<BillingCustomer> {
    const existing = await this.prisma.billingCustomer.findUnique({
      where: { organizationId_providerId: { organizationId, providerId } },
    });
    if (existing) return existing;

    const providerRow = await this.prisma.billingProvider.findUnique({
      where: { id: providerId },
    });
    if (!providerRow) raise('PROVIDER_NOT_FOUND');
    if (providerRow.status !== 'ACTIVE') raise('PROVIDER_INACTIVE');

    const configuration: ProviderConfiguration = {
      environment: providerRow.environment,
    };

    let providerCustomerId: string | null = null;
    const provider = this.registry.resolve(providerRow.providerKey);
    if (!provider) raise('UNSUPPORTED_PROVIDER_KEY');

    if (provider.findCustomerByExternalId) {
      try {
        const snapshot = await provider.findCustomerByExternalId(
          organizationId,
          configuration,
        );
        providerCustomerId = snapshot?.providerCustomerId ?? null;
      } catch (err) {
        this.logger.warn(
          `Customer reconciliation failed for org=${organizationId} provider=${providerRow.providerKey}:`,
          err,
        );
      }
    }

    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { email: true, name: true },
    });
    if (!org) raise('ORG_NOT_FOUND');

    if (!providerCustomerId) {
      const created = await provider.createCustomer(
        {
          organizationId,
          email: org.email,
          name: org.name,
        },
        configuration,
      );
      providerCustomerId = created.providerCustomerId;
    }

    const mapping = await this.prisma.billingCustomer.create({
      data: {
        organizationId,
        providerId,
        providerCustomerId,
        email: org.email,
      },
    });

    this.logger.log(
      `Billing customer mapped: org=${organizationId} provider=${providerRow.providerKey} customer=${providerCustomerId}`,
    );
    return mapping;
  }

  /** Local-only lookup. Raises CUSTOMER_MAPPING_NOT_FOUND when absent. */
  async getCustomer(
    organizationId: string,
    providerId: string,
  ): Promise<BillingCustomer> {
    const mapping = await this.prisma.billingCustomer.findUnique({
      where: { organizationId_providerId: { organizationId, providerId } },
    });
    if (!mapping) raise('CUSTOMER_MAPPING_NOT_FOUND');
    return mapping;
  }

  /** Finds the mapping that owns a provider subscription row, if any. */
  async findByProviderCustomerId(
    providerId: string,
    providerCustomerId: string,
  ): Promise<BillingCustomer | null> {
    return this.prisma.billingCustomer.findUnique({
      where: {
        providerId_providerCustomerId: { providerId, providerCustomerId },
      },
    });
  }

  /** Audit entity names used by this service. */
  readonly entities = BILLING_ENTITIES;
}
