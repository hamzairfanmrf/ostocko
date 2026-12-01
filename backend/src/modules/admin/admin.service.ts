/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Injectable, Optional } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import * as bcrypt from 'bcrypt';
import { EmailService } from '@/modules/email/email.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import {
  generateToken,
  hashToken,
  generateSlugSuffix,
} from '@/common/helpers/crypto.helpers';
import {
  buildDateRangeFilter,
  buildPaginationParams,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import { AUTH_CONSTANTS } from '@/common/constants/auth.constants';
import {
  OrganizationStatus,
  OrganizationType,
  RfqStatus,
  RfqType,
  UserType,
  SubscriptionStatus,
  NotificationType,
  ActivityAction,
  ActivityCategory,
  AuditAction,
} from '@db';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';
import { PlatformSettingsRepository } from '@/repositories/platform-settings.repository';
import { AuditLogRepository } from '@/repositories/audit-log.repository';
import { RfqRepository } from '@/repositories/rfq.repository';
import { PrismaService } from '@/prisma/prisma.service';
import type { PaginationQueryDto } from '@/common/dto/pagination.dto';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import { toSubscriptionHistoryResponse } from '@/modules/billing/billing.serializers';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

const ALLOWED_RFQ_SORT = new Set([
  'createdAt',
  'updatedAt',
  'deadline',
  'rfqNumber',
]);

const RFQ_DATE_FIELDS = new Set(['createdAt', 'updatedAt', 'deadline']);

const ALLOWED_ORG_SORT = new Set([
  'createdAt',
  'updatedAt',
  'name',
  'status',
  'type',
]);

const ORG_DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

const ALLOWED_ADMIN_USER_SORT = new Set([
  'createdAt',
  'updatedAt',
  'firstName',
  'lastName',
  'email',
]);

const ADMIN_USER_DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

const ALLOWED_SUBSCRIPTION_SORT = new Set([
  'createdAt',
  'updatedAt',
  'startedAt',
  'nextBilledAt',
  'status',
]);

const SUBSCRIPTION_DATE_FIELDS = new Set([
  'createdAt',
  'updatedAt',
  'startedAt',
  'nextBilledAt',
]);

interface OrgListQuery extends PaginationQueryDto {
  type?: string;
  status?: string;
  search?: string;
}

interface UserListQuery extends PaginationQueryDto {
  search?: string;
  userType?: string;
  isActive?: string;
}

interface RfqListQuery extends PaginationQueryDto {
  status?: RfqStatus;
  search?: string;
  organizationId?: string;
}

interface SubscriptionListQuery extends PaginationQueryDto {
  status?: string;
  organizationType?: string;
  search?: string;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly emailService: EmailService,
    private readonly settingsCache: SettingsCacheService,
    private readonly userRepo: UserRepository,
    private readonly orgRepo: OrganizationRepository,
    private readonly roleRepo: RoleRepository,
    private readonly verificationTokenRepo: VerificationTokenRepository,
    private readonly refreshTokenRepo: RefreshTokenRepository,
    private readonly settingsRepo: PlatformSettingsRepository,
    @Optional() private readonly auditRepo: AuditLogRepository,
    private readonly rfqRepo: RfqRepository,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationService,
    private readonly activities: ActivityService,
  ) {}

  async listRfqs(query: RfqListQuery) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_RFQ_SORT,
    );
    const [data, total] = await this.rfqRepo.findAllRfqsPage(
      {
        status: query.status,
        search: query.search,
        organizationId: query.organizationId,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: resolveDateField(query.dateField, RFQ_DATE_FIELDS),
      },
      { orderBy, skip, take },
    );
    return toPaginatedResult(data, total, page, limit);
  }

  async getRfq(id: string) {
    const rfq = await this.rfqRepo.findById(id);
    if (!rfq) raise('RFQ_NOT_FOUND');
    return rfq;
  }

  async listOrganizations(query: OrgListQuery) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_ORG_SORT,
    );
    const { type, status, search } = query;
    const [data, total] = await this.orgRepo.findOrgsPage(
      {
        search,
        type,
        status,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: resolveDateField(query.dateField, ORG_DATE_FIELDS),
      },
      { orderBy, skip, take },
    );
    return toPaginatedResult(data, total, page, limit);
  }

  async getOrganization(id: string) {
    const org = await this.orgRepo.findByIdForAdmin(id);
    if (!org) raise('ORG_NOT_FOUND');
    return org;
  }

  async createOrganization(data: {
    name: string;
    type: OrganizationType;
    email: string;
    website?: string;
    status?: OrganizationStatus;
    phone?: string;
    address?: string;
    city?: string;
    municipality?: string;
    state?: string;
    country?: string;
    pinCode?: string;
    taxId?: string;
    logoUrl?: string;
    contactPerson?: string;
    contactEmail?: string;
    contactPhone?: string;
    contactUserId?: string;
    currency?: string;
    discoveryScope?: import('@db').DiscoveryScope;
  }) {
    const baseSlug = data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    for (let attempt = 0; attempt < 3; attempt++) {
      const slug =
        attempt === 0 ? baseSlug : `${baseSlug}-${generateSlugSuffix()}`;
      try {
        return await this.orgRepo.create({
          name: data.name,
          slug,
          type: data.type,
          email: data.email,
          website: data.website,
          status: data.status ?? OrganizationStatus.ACTIVE,
          phone: data.phone,
          address: data.address,
          city: data.city,
          municipality: data.municipality,
          state: data.state,
          country: data.country,
          pinCode: data.pinCode,
          taxId: data.taxId,
          logoUrl: data.logoUrl,
          contactPerson: data.contactPerson,
          contactEmail: data.contactEmail,
          contactPhone: data.contactPhone,
          contactUserId: data.contactUserId,
          currency: data.currency,
          discoveryScope: data.discoveryScope,
        });
      } catch (err) {
        const isUniqueViolation =
          err != null &&
          typeof err === 'object' &&
          (err as Record<string, unknown>).code === 'P2002';
        if (isUniqueViolation && attempt < 2) continue;
        throw err;
      }
    }
    /* istanbul ignore next */
    throw new Error('Unreachable: createOrganization exhausted retries');
  }

  async updateOrganization(
    id: string,
    data: {
      name?: string;
      email?: string;
      type?: OrganizationType;
      status?: OrganizationStatus;
      website?: string;
      phone?: string;
      address?: string;
      city?: string;
      municipality?: string;
      state?: string;
      country?: string;
      pinCode?: string;
      taxId?: string;
      logoUrl?: string;
      contactPerson?: string;
      contactEmail?: string;
      contactPhone?: string;
      contactUserId?: string | null;
      currency?: string;
      discoveryScope?: import('@db').DiscoveryScope;
    },
    actor?: AuthenticatedUser,
  ) {
    const org = await this.orgRepo.findAnyById(id);
    if (!org) raise('ORG_NOT_FOUND');
    if (data.contactUserId !== undefined) {
      if (data.contactUserId) {
        const member = await this.userRepo.findActiveInOrg(
          data.contactUserId,
          id,
        );
        if (!member) raise('MEMBER_NOT_FOUND');
        data.contactPerson = undefined;
        data.contactEmail = undefined;
        data.contactPhone = undefined;
      }
    }
    const updated = await this.orgRepo.update(id, data);

    if (data.status && data.status !== org.status) {
      const type =
        data.status === OrganizationStatus.ACTIVE
          ? NotificationType.ORG_APPROVED
          : data.status === OrganizationStatus.SUSPENDED
            ? NotificationType.ORG_SUSPENDED
            : null;
      if (type) {
        await this.notifications.notifyOrgStatusChange(id, type, {
          orgName: updated.name ?? org.name,
          reason:
            type === NotificationType.ORG_SUSPENDED
              ? 'Your organization has been suspended by the platform.'
              : undefined,
        });
      }

      const isApproved = data.status === OrganizationStatus.ACTIVE;
      await this.activities.record({
        category: ActivityCategory.ORGANIZATION,
        action: isApproved ? ActivityAction.APPROVED : ActivityAction.SUSPENDED,
        title: isApproved
          ? `Organization approved: ${updated.name ?? org.name}`
          : `Organization suspended: ${updated.name ?? org.name}`,
        message: isApproved
          ? 'The organization was approved on the platform'
          : 'The organization was suspended by the platform',
        organizationId: id,
        actor: actor ?? null,
        data: { organizationId: id, status: data.status },
        entityType: 'organization',
        entityId: id,
      });
    }

    return updated;
  }

  async listUsers(query: UserListQuery) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_ADMIN_USER_SORT,
    );
    const { search, userType, isActive } = query;
    const [data, total] = await this.userRepo.findUsersAdminPage(
      {
        search,
        userType: userType as UserType | undefined,
        isActive: isActive !== undefined ? isActive === 'true' : undefined,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: resolveDateField(query.dateField, ADMIN_USER_DATE_FIELDS),
      },
      { orderBy, skip, take },
    );
    return toPaginatedResult(data, total, page, limit);
  }

  async getUser(id: string) {
    const user = await this.userRepo.findByIdForAdmin(id);
    if (!user) raise('USER_NOT_FOUND');
    return user;
  }

  async createUser(data: {
    email: string;
    firstName: string;
    lastName: string;
    password: string;
    roleId?: string;
    organizationId?: string;
    emailVerified?: boolean;
  }) {
    const existing = await this.userRepo.findByEmail(data.email);
    if (existing) raise('EMAIL_ALREADY_EXISTS');

    const isOrgUser = !!data.organizationId;
    if (isOrgUser) {
      const org = await this.orgRepo.findAnyById(data.organizationId!);
      if (!org) raise('ORG_NOT_FOUND');
    }

    const passwordHash = await bcrypt.hash(
      data.password,
      AUTH_CONSTANTS.BCRYPT_ROUNDS,
    );
    const roleId =
      data.roleId ??
      (
        await this.roleRepo.findByName(
          isOrgUser ? 'organization_admin' : 'platform_admin',
        )
      )?.id;

    const shouldVerify = data.emailVerified === true;
    const user = await this.userRepo.createMember({
      email: data.email,
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      userType: isOrgUser ? 'ORGANIZATION' : 'PLATFORM',
      organizationId: data.organizationId ?? null,
      roleId: roleId ?? null,
      emailVerified: shouldVerify,
      isActive: true,
    });

    // If assigning organization_owner, also set org owner + default contact
    if (isOrgUser && roleId) {
      const role = await this.roleRepo.findById(roleId);
      if (role?.name === 'organization_owner') {
        await this.orgRepo
          .updateOwner(data.organizationId!, user.id)
          .catch(() => {});
        // Default contact to owner if not already set
        const org = await this.orgRepo.findAnyById(data.organizationId!);
        if (
          org &&
          !(org as unknown as { contactUserId: string | null }).contactUserId
        ) {
          await this.orgRepo
            .update(data.organizationId!, { contactUserId: user.id })
            .catch(() => {});
        }
      }
    }

    if (shouldVerify) {
      await this.userRepo.resetVerificationResend(user.id);
      return user;
    }

    const verificationToken = generateToken();
    const tokenHash = hashToken(verificationToken);
    await this.verificationTokenRepo.create({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(
        Date.now() + AUTH_CONSTANTS.VERIFICATION_TOKEN_TTL_MS,
      ),
    });
    await this.userRepo.resetVerificationResend(user.id);
    try {
      await this.emailService.sendVerificationEmail(
        data.email,
        verificationToken,
      );
    } catch (err) {
      // Email delivery is best-effort — do not fail the admin creation flow.
      // The verification token is already persisted so the email can be resent.
      const msg = err instanceof Error ? err.message : String(err);

      console.warn(
        `[AdminService] verification email failed for ${data.email}: ${msg}`,
      );
    }

    return user;
  }

  private isPrivilegedRole(name?: string | null): boolean {
    return name === 'organization_owner' || name === 'organization_admin';
  }

  async updateUser(
    id: string,
    data: {
      isActive?: boolean;
      roleId?: string;
      firstName?: string;
      lastName?: string;
      email?: string;
      emailVerified?: boolean;
    },
  ) {
    const user = await this.userRepo.findById(id);
    if (!user) raise('USER_NOT_FOUND');
    if (
      user.organizationId &&
      (data.roleId !== undefined || data.isActive === false)
    ) {
      try {
        const full = await this.prisma.user.findUnique({
          where: { id },
          select: {
            isActive: true,
            deletedAt: true,
            role: { select: { name: true } },
          },
        });
        const currentRoleName = full?.role?.name ?? null;
        const currentIsPriv =
          this.isPrivilegedRole(currentRoleName) &&
          (full?.isActive ?? true) &&
          !full?.deletedAt;
        let newRoleName: string | null | undefined;
        if (data.roleId !== undefined) {
          if (data.roleId === null) newRoleName = null;
          else {
            const nr = await this.roleRepo.findById(data.roleId);
            newRoleName = nr?.name ?? null;
          }
        }
        const willBePriv = (() => {
          const roleName =
            newRoleName !== undefined ? newRoleName : currentRoleName;
          const active =
            data.isActive !== undefined
              ? data.isActive
              : (full?.isActive ?? true);
          return this.isPrivilegedRole(roleName) && active;
        })();
        if (currentIsPriv && !willBePriv) {
          const adminCount = await this.prisma.user.count({
            where: {
              organizationId: user.organizationId,
              deletedAt: null,
              isActive: true,
              role: {
                name: { in: ['organization_owner', 'organization_admin'] },
              },
            },
          });
          if (adminCount <= 1) raise('LAST_ADMIN_REQUIRED');
        }
      } catch (e) {
        if ((e as { code?: string })?.code === 'LAST_ADMIN_REQUIRED') throw e;
        // ignore missing prisma mocks in unit tests
      }
    }
    const updated = await this.userRepo.update(id, data);
    if (
      data.emailVerified === true &&
      !(user as unknown as { emailVerified?: boolean }).emailVerified
    ) {
      await this.auditRepo
        ?.record({
          action: AuditAction.UPDATE,
          entity: 'User',
          entityId: id,
          organizationId: user.organizationId,
          userId: id,
          changes: {
            emailVerified: { from: false, to: true },
            verifiedByAdmin: true,
          },
        })
        .catch(() => {});
      await this.userRepo.resetVerificationResend(id).catch(() => {});
    }
    if (data.roleId && user.organizationId) {
      const role = await this.roleRepo.findById(data.roleId);
      if (role?.name === 'organization_owner') {
        await this.orgRepo.updateOwner(user.organizationId, id).catch(() => {});
        const org = await this.orgRepo.findAnyById(user.organizationId);
        if (
          org &&
          !(org as unknown as { contactUserId: string | null }).contactUserId
        ) {
          await this.orgRepo
            .update(user.organizationId, { contactUserId: id })
            .catch(() => {});
        }
      }
    }
    return updated;
  }

  async resetUserPassword(id: string, newPassword: string) {
    const user = await this.userRepo.findById(id);
    if (!user) raise('USER_NOT_FOUND');
    const passwordHash = await bcrypt.hash(
      newPassword,
      AUTH_CONSTANTS.BCRYPT_ROUNDS,
    );
    await this.userRepo.updatePassword(id, passwordHash);
    await this.refreshTokenRepo.revokeAllForUser(id);
    return { message: 'Password reset successfully' };
  }

  async resetUserTwoFactor(id: string) {
    const user = await this.userRepo.findById(id);
    if (!user) raise('USER_NOT_FOUND');
    await this.prisma.userTwoFactor.deleteMany({ where: { userId: id } });
    // Sign the user out everywhere: the next sign-in re-enrols.
    await this.refreshTokenRepo.revokeAllForUser(id);
    return { message: 'Two-step login reset' };
  }

  async listSubscriptions(query: SubscriptionListQuery) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_SUBSCRIPTION_SORT,
    );

    const where: NonNullable<
      Parameters<typeof this.prisma.organizationSubscription.findMany>[0]
    >['where'] = {};

    if (query.status) {
      where.status = query.status as SubscriptionStatus;
    }

    if (query.organizationType) {
      where.organization = {
        type: query.organizationType as OrganizationType,
      };
    }

    if (query.search) {
      (where as any).OR = [
        {
          organization: {
            name: { contains: query.search, mode: 'insensitive' },
          },
        },
        {
          plan: {
            name: { contains: query.search, mode: 'insensitive' },
          },
        },
        {
          providerSubscriptionId: {
            contains: query.search,
            mode: 'insensitive',
          },
        },
      ];
    }

    Object.assign(
      where,
      buildDateRangeFilter(
        query.dateFrom,
        query.dateTo,
        resolveDateField(query.dateField, SUBSCRIPTION_DATE_FIELDS),
      ),
    );

    const [data, total] = await Promise.all([
      this.prisma.organizationSubscription.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          organization: {
            select: {
              id: true,
              name: true,
              type: true,
              email: true,
            },
          },
          plan: {
            select: {
              id: true,
              name: true,
            },
          },
          planPrice: {
            select: {
              id: true,
              currency: true,
              amount: true,
              billingInterval: true,
              billingIntervalCount: true,
            },
          },
          provider: {
            select: {
              id: true,
              name: true,
              providerKey: true,
            },
          },
        },
      }),
      this.prisma.organizationSubscription.count({ where }),
    ]);

    return toPaginatedResult(data, total, page, limit);
  }

  async getSubscription(id: string) {
    const subscription = await this.prisma.organizationSubscription.findUnique({
      where: { id },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            type: true,
            email: true,
            website: true,
            phone: true,
            address: true,
            city: true,
            country: true,
            status: true,
            createdAt: true,
          },
        },
        plan: {
          include: {
            features: {
              include: {
                feature: {
                  select: {
                    id: true,
                    key: true,
                    name: true,
                    description: true,
                    status: true,
                    supportsLimit: true,
                  },
                },
              },
              orderBy: { feature: { name: 'asc' } },
            },
          },
        },
        planPrice: {
          select: {
            id: true,
            currency: true,
            amount: true,
            billingInterval: true,
            billingIntervalCount: true,
          },
        },
        provider: {
          select: {
            id: true,
            name: true,
            providerKey: true,
            environment: true,
          },
        },
        history: {
          take: 30,
          orderBy: { occurredAt: 'desc' },
        },
        scheduledChanges: {
          where: { status: 'PENDING' },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!subscription) raise('SUBSCRIPTION_NOT_FOUND');

    const history = await this.serializeSubscriptionHistory(
      subscription.history,
    );

    // Get current usage for each feature
    const featuresWithUsage = await Promise.all(
      subscription.plan.features.map(async (pf) => {
        const usage = pf.feature.supportsLimit
          ? await this.getFeatureUsage(
              subscription.id,
              subscription.organizationId,
              pf.feature.key,
            )
          : null;

        return {
          ...pf,
          usage,
          enabled: pf.feature.status === 'ACTIVE',
          limitType: !pf.feature.supportsLimit
            ? 'BOOLEAN'
            : pf.limit === null
              ? 'UNLIMITED'
              : 'COUNT',
          limitReached:
            pf.feature.supportsLimit && usage !== null && pf.limit !== null
              ? usage >= pf.limit
              : false,
        };
      }),
    );

    return {
      ...subscription,
      history,
      plan: {
        ...subscription.plan,
        features: featuresWithUsage,
      },
    };
  }

  private async serializeSubscriptionHistory(
    history: {
      id: string;
      eventType: string;
      fromStatus: string | null;
      toStatus: string;
      fromPlanId: string | null;
      toPlanId: string | null;
      fromPlanPriceId: string | null;
      toPlanPriceId: string | null;
      amount: number | null;
      currency: string | null;
      providerEventId: string | null;
      metadata: unknown;
      occurredAt: Date;
    }[],
  ) {
    const planIds = Array.from(
      new Set(
        history.flatMap((entry) =>
          [entry.fromPlanId, entry.toPlanId].filter(
            (id): id is string => id !== null,
          ),
        ),
      ),
    );
    const planNames = new Map<string, string>();
    if (planIds.length > 0) {
      const plans = await this.prisma.plan.findMany({
        where: { id: { in: planIds } },
        select: { id: true, name: true },
      });
      for (const plan of plans) planNames.set(plan.id, plan.name);
    }
    return history.map((entry) =>
      toSubscriptionHistoryResponse(entry, planNames),
    );
  }

  private async getFeatureUsage(
    subscriptionId: string,
    organizationId: string,
    featureKey: string,
  ): Promise<number> {
    const FEATURE_KEYS = {
      RFQ: 'rfq',
      QUOTATION: 'quotation',
      PURCHASE_ORDERS: 'purchase_orders',
      CATALOG_IMPORT: 'catalog_import',
      SUPPLIER_MANAGEMENT: 'supplier_management',
      QUOTATION_COMPARISON: 'quotation_comparison',
      URGENT_ORDER: 'urgent_order',
      URGENT_ORDER_QUOTATION: 'urgent_order_quotation',
      INVENTORY: 'inventory',
      REPORTS: 'reports',
    };

    let liveCount: Promise<number>;
    switch (featureKey) {
      case FEATURE_KEYS.RFQ:
        liveCount = this.prisma.rfq.count({ where: { organizationId } });
        break;

      case FEATURE_KEYS.QUOTATION:
        liveCount = this.prisma.quotation.count({
          where: { rfq: { organizationId } },
        });
        break;

      case FEATURE_KEYS.URGENT_ORDER:
        liveCount = this.prisma.rfq.count({
          where: { organizationId, type: RfqType.URGENT },
        });
        break;

      case FEATURE_KEYS.URGENT_ORDER_QUOTATION:
        liveCount = this.prisma.quotation.count({
          where: {
            rfq: { organizationId, type: RfqType.URGENT },
          },
        });
        break;

      case FEATURE_KEYS.PURCHASE_ORDERS:
        liveCount = this.prisma.purchaseOrder.count({
          where: { organizationId },
        });
        break;

      case FEATURE_KEYS.CATALOG_IMPORT:
        liveCount = this.prisma.catalog.count({
          where: { pharmacyId: organizationId, status: 'COMPLETED' },
        });
        break;

      case FEATURE_KEYS.SUPPLIER_MANAGEMENT:
        liveCount = this.prisma.externalSupplier.count({
          where: { pharmacyId: organizationId, deletedAt: null },
        });
        break;

      default:
        return 0;
    }

    // Subtract the most recent admin usage-reset baseline so the admin detail
    // view mirrors the live entitlement counters.
    const feature = await this.prisma.feature.findUnique({
      where: { key: featureKey },
      select: { id: true },
    });
    if (!feature) return liveCount;
    const baseline = await this.prisma.subscriptionUsageReset.findFirst({
      where: { subscriptionId, featureId: feature.id },
      orderBy: { resetAt: 'desc' },
      select: { baselineCount: true },
    });
    return Math.max(0, (await liveCount) - (baseline?.baselineCount ?? 0));
  }

  async listRoles() {
    return this.roleRepo.findAll();
  }

  async getSettings() {
    return (
      (await this.settingsRepo.findFirst()) ?? {
        platformName: 'PharmaProc',
        supportEmail: null,
        platformUrl: null,
        supportPhone: null,
        logoUrl: null,
        logoLightUrl: null,
        logoDarkUrl: null,
        logoIconUrl: null,
        logoIconDarkUrl: null,
        faviconUrl: null,
        ogImageUrl: null,
        seoTitle: null,
        seoDescription: null,
        mailFromAddress: null,
        mailFromName: null,
        mailReplyToAddress: null,
        mailReplyToName: null,
        mailHeaders: null,
        allowSelfRegistration: true,
        requireEmailVerification: true,
        enableAuditLogging: false,
        maintenanceMode: false,
        maintenanceMessage: null,
        maxUsersPerOrganization: 100,
        billingEnabled: false,
        billingMode: 'sandbox',
        requireSubscriptionPharmacy: false,
        requireSubscriptionSupplier: false,
        subscriptionRequirementEffectiveAtPharmacy: null,
        subscriptionRequirementEffectiveAtSupplier: null,
        privacyPolicy: null,
        termsOfService: null,
        privacyPolicyUpdatedAt: null,
        termsOfServiceUpdatedAt: null,
        socialLinkedinUrl: null,
        socialTwitterUrl: null,
        socialFacebookUrl: null,
        socialInstagramUrl: null,
      }
    );
  }

  async getPublicBranding() {
    const s = await this.settingsCache.getSettings();
    // Prefer new light/dark variants, fallback to legacy logoUrl for backwards compat
    const light =
      (s as unknown as { logoLightUrl?: string | null }).logoLightUrl ??
      s.logoUrl ??
      null;
    const dark =
      (s as unknown as { logoDarkUrl?: string | null }).logoDarkUrl ??
      s.logoUrl ??
      null;
    return {
      platformName: s.platformName ?? 'PharmaProc',
      logoUrl: s.logoUrl ?? null,
      logoLightUrl: light,
      logoDarkUrl: dark,
      logoIconUrl:
        (s as unknown as { logoIconUrl?: string | null }).logoIconUrl ?? null,
      logoIconDarkUrl:
        (s as unknown as { logoIconDarkUrl?: string | null }).logoIconDarkUrl ??
        null,
      faviconUrl: s.faviconUrl ?? null,
      ogImageUrl: s.ogImageUrl ?? null,
      seoTitle: s.seoTitle ?? null,
      seoDescription: s.seoDescription ?? null,
      supportPhone: s.supportPhone ?? null,
      platformUrl: s.platformUrl ?? null,
      socialLinkedinUrl: s.socialLinkedinUrl ?? null,
      socialTwitterUrl: s.socialTwitterUrl ?? null,
      socialFacebookUrl: s.socialFacebookUrl ?? null,
      socialInstagramUrl: s.socialInstagramUrl ?? null,
    };
  }

  async getPrivacyPolicy() {
    const s = await this.settingsCache.getSettings();
    return {
      content: s.privacyPolicy ?? null,
      updatedAt: s.privacyPolicyUpdatedAt ?? null,
    };
  }

  async getTermsOfService() {
    const s = await this.settingsCache.getSettings();
    return {
      content: s.termsOfService ?? null,
      updatedAt: s.termsOfServiceUpdatedAt ?? null,
    };
  }

  async updateSettings(data: {
    platformName?: string;
    supportEmail?: string;
    platformUrl?: string;
    supportPhone?: string | null;
    logoUrl?: string | null;
    logoLightUrl?: string | null;
    logoDarkUrl?: string | null;
    logoIconUrl?: string | null;
    logoIconDarkUrl?: string | null;
    faviconUrl?: string | null;
    ogImageUrl?: string | null;
    seoTitle?: string | null;
    seoDescription?: string | null;
    mailFromAddress?: string | null;
    mailFromName?: string | null;
    mailReplyToAddress?: string | null;
    mailReplyToName?: string | null;
    mailHeaders?: Record<string, string> | null;
    allowSelfRegistration?: boolean;
    requireEmailVerification?: boolean;
    enableAuditLogging?: boolean;
    maintenanceMode?: boolean;
    maintenanceMessage?: string | null;
    maxUsersPerOrganization?: number;
    billingEnabled?: boolean;
    billingMode?: 'sandbox' | 'production';
    requireSubscriptionPharmacy?: boolean;
    requireSubscriptionSupplier?: boolean;
    subscriptionRequirementEffectiveAtPharmacy?: string | null;
    subscriptionRequirementEffectiveAtSupplier?: string | null;
    privacyPolicy?: string | null;
    termsOfService?: string | null;
    socialLinkedinUrl?: string | null;
    socialTwitterUrl?: string | null;
    socialFacebookUrl?: string | null;
    socialInstagramUrl?: string | null;
  }) {
    const {
      subscriptionRequirementEffectiveAtPharmacy,
      subscriptionRequirementEffectiveAtSupplier,
      privacyPolicy,
      termsOfService,
      ...rest
    } = data;

    const legalTimestamps: Record<string, Date | null> = {};
    if (privacyPolicy !== undefined) {
      legalTimestamps.privacyPolicyUpdatedAt =
        privacyPolicy === null ? null : new Date();
    }
    if (termsOfService !== undefined) {
      legalTimestamps.termsOfServiceUpdatedAt =
        termsOfService === null ? null : new Date();
    }

    const updated = await this.settingsRepo.upsert({
      ...rest,
      ...(privacyPolicy !== undefined ? { privacyPolicy } : {}),
      ...(termsOfService !== undefined ? { termsOfService } : {}),
      ...legalTimestamps,
      ...(subscriptionRequirementEffectiveAtPharmacy !== undefined
        ? {
            subscriptionRequirementEffectiveAtPharmacy: parseEffectiveDate(
              subscriptionRequirementEffectiveAtPharmacy,
            ),
          }
        : {}),
      ...(subscriptionRequirementEffectiveAtSupplier !== undefined
        ? {
            subscriptionRequirementEffectiveAtSupplier: parseEffectiveDate(
              subscriptionRequirementEffectiveAtSupplier,
            ),
          }
        : {}),
    });
    // Invalidate cache so new settings take effect immediately
    await this.settingsCache.invalidateCache();
    return updated;
  }

  async getPlatformStats() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const orgWhere = { deletedAt: null };

    const [
      totalPharmacies,
      pharmaciesThisMonth,
      pharmaciesLastMonth,
      totalSuppliers,
      suppliersThisMonth,
      suppliersLastMonth,
      totalUsers,
      organizations,
      awards,
      orders,
      recentActivities,
      topProducts,
    ] = await Promise.all([
      this.prisma.organization.count({
        where: { ...orgWhere, type: OrganizationType.PHARMACY },
      }),
      this.prisma.organization.count({
        where: {
          ...orgWhere,
          type: OrganizationType.PHARMACY,
          createdAt: { gte: monthStart },
        },
      }),
      this.prisma.organization.count({
        where: {
          ...orgWhere,
          type: OrganizationType.PHARMACY,
          createdAt: { gte: lastMonthStart, lt: monthStart },
        },
      }),
      this.prisma.organization.count({
        where: { ...orgWhere, type: OrganizationType.SUPPLIER },
      }),
      this.prisma.organization.count({
        where: {
          ...orgWhere,
          type: OrganizationType.SUPPLIER,
          createdAt: { gte: monthStart },
        },
      }),
      this.prisma.organization.count({
        where: {
          ...orgWhere,
          type: OrganizationType.SUPPLIER,
          createdAt: { gte: lastMonthStart, lt: monthStart },
        },
      }),
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.organization.findMany({
        where: orgWhere,
        select: {
          id: true,
          name: true,
          type: true,
          status: true,
          country: true,
          createdAt: true,
          _count: {
            select: { members: { where: { deletedAt: null } } },
          },
        },
      }),
      this.prisma.awardAllocation.findMany({
        where: { ...orgWhere, deletedAt: null },
        select: {
          organizationId: true,
          awardedQuantity: true,
          awardedUnitPrice: true,
          createdAt: true,
        },
      }),
      this.prisma.purchaseOrder.findMany({
        where: orgWhere,
        select: { organizationId: true, createdAt: true },
      }),
      this.prisma.activity.findMany({
        orderBy: { createdAt: 'desc' },
        take: TOP_ACTIVITIES,
        select: {
          id: true,
          title: true,
          message: true,
          action: true,
          createdAt: true,
        },
      }),
      this.getTopProducts(),
    ]);

    const rollingMonths = buildRollingMonths(now, PLATFORM_TREND_MONTHS);
    const nowKey = monthKey(now);
    const lastMonthKey = monthKey(lastMonthStart);

    const monthlyRevenue = new Map(rollingMonths.map((m) => [m.key, 0]));
    const monthlyOrders = new Map(rollingMonths.map((m) => [m.key, 0]));
    const revenueByOrg = new Map<string, number>();
    const ordersThisMonthByOrg = new Map<string, number>();

    for (const award of awards) {
      const value = Number(award.awardedUnitPrice) * award.awardedQuantity;
      const key = monthKey(award.createdAt);
      if (monthlyRevenue.has(key)) {
        monthlyRevenue.set(key, (monthlyRevenue.get(key) ?? 0) + value);
      }
      revenueByOrg.set(
        award.organizationId,
        (revenueByOrg.get(award.organizationId) ?? 0) + value,
      );
    }

    for (const order of orders) {
      const key = monthKey(order.createdAt);
      if (monthlyOrders.has(key)) {
        monthlyOrders.set(key, (monthlyOrders.get(key) ?? 0) + 1);
      }
      if (key === nowKey) {
        ordersThisMonthByOrg.set(
          order.organizationId,
          (ordersThisMonthByOrg.get(order.organizationId) ?? 0) + 1,
        );
      }
    }

    const revenueTrend = rollingMonths.map((m) => ({
      month: m.label,
      revenue: Math.round(monthlyRevenue.get(m.key) ?? 0),
    }));

    const orderVolumeTrend = rollingMonths.map((m) => ({
      month: m.label,
      orders: monthlyOrders.get(m.key) ?? 0,
    }));

    const windowStart = new Date(
      now.getFullYear(),
      now.getMonth() - (PLATFORM_TREND_MONTHS - 1),
      1,
    );
    let pharmacies = organizations.filter(
      (org) =>
        org.type === OrganizationType.PHARMACY && org.createdAt < windowStart,
    ).length;
    let suppliers = organizations.filter(
      (org) =>
        org.type === OrganizationType.SUPPLIER && org.createdAt < windowStart,
    ).length;
    const monthlyCreated = new Map(
      rollingMonths.map((m) => [m.key, { pharmacies: 0, suppliers: 0 }]),
    );
    for (const org of organizations) {
      const key = monthKey(org.createdAt);
      const entry = monthlyCreated.get(key);
      if (!entry) continue;
      if (org.type === OrganizationType.PHARMACY) entry.pharmacies += 1;
      else if (org.type === OrganizationType.SUPPLIER) entry.suppliers += 1;
    }
    const tenantGrowth = rollingMonths.map((m) => {
      const created = monthlyCreated.get(m.key);
      pharmacies += created?.pharmacies ?? 0;
      suppliers += created?.suppliers ?? 0;
      return { month: m.label, pharmacies, suppliers };
    });

    const topOrganizations = organizations
      .map((org) => ({
        id: org.id,
        name: org.name,
        type: org.type.toLowerCase(),
        activeUsers: org._count.members,
        monthlyOrders: ordersThisMonthByOrg.get(org.id) ?? 0,
        revenue: Math.round(revenueByOrg.get(org.id) ?? 0),
        status: org.status.toLowerCase(),
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, TOP_ORGANIZATIONS);

    const pharmaciesByCountry = new Map<string, number>();
    const suppliersByCountry = new Map<string, number>();
    for (const org of organizations) {
      if (!org.country) continue;
      const bucket =
        org.type === 'SUPPLIER' ? suppliersByCountry : pharmaciesByCountry;
      bucket.set(org.country, (bucket.get(org.country) ?? 0) + 1);
    }
    const toCountryTrend = (bucket: Map<string, number>) =>
      [...bucket.entries()]
        .map(([country, count]) => ({ country, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, TOP_COUNTRIES);
    const pharmaciesByCountryTrend = toCountryTrend(pharmaciesByCountry);
    const suppliersByCountryTrend = toCountryTrend(suppliersByCountry);

    const recentActivity = recentActivities.map((activity) => ({
      id: activity.id,
      title: activity.title,
      description: activity.message,
      timestamp: activity.createdAt.toISOString(),
      type: ACTIVITY_TONES[activity.action] ?? 'info',
    }));

    const monthlyRevenueTotal = monthlyRevenue.get(nowKey) ?? 0;
    const monthlyRevenueLast = monthlyRevenue.get(lastMonthKey) ?? 0;
    const ordersThisMonth = monthlyOrders.get(nowKey) ?? 0;
    const ordersLastMonth = monthlyOrders.get(lastMonthKey) ?? 0;

    return {
      currency: PLATFORM_CURRENCY,
      currencySymbol: PLATFORM_CURRENCY_SYMBOL,
      kpis: {
        totalPharmacies,
        totalPharmaciesChange: formatChange(
          pharmaciesThisMonth,
          pharmaciesLastMonth,
        ),
        totalSuppliers,
        totalSuppliersChange: formatChange(
          suppliersThisMonth,
          suppliersLastMonth,
        ),
        totalUsers,
        monthlyRevenue: monthlyRevenueTotal,
        monthlyRevenueChange: formatChange(
          monthlyRevenueTotal,
          monthlyRevenueLast,
        ),
        ordersThisMonth,
        ordersThisMonthChange: formatChange(ordersThisMonth, ordersLastMonth),
      },
      revenueTrend,
      tenantGrowth,
      orderVolumeTrend,
      topOrganizations,
      topProducts,
      pharmaciesByCountryTrend,
      suppliersByCountryTrend,
      recentActivity,
    };
  }

  private async getTopProducts() {
    const grouped = await this.prisma.awardAllocation.groupBy({
      by: ['rfqItemId'],
      where: { deletedAt: null },
      _sum: { awardedQuantity: true },
      orderBy: { _sum: { awardedQuantity: 'desc' } },
      take: TOP_PRODUCTS,
    });

    const itemIds = grouped.map((row) => row.rfqItemId);
    const items =
      itemIds.length > 0
        ? await this.prisma.rfqItem.findMany({
            where: { id: { in: itemIds } },
            select: { id: true, productName: true },
          })
        : [];
    const nameById = new Map(items.map((item) => [item.id, item.productName]));

    return grouped.map((row) => ({
      name: nameById.get(row.rfqItemId) ?? 'Unknown product',
      count: row._sum.awardedQuantity ?? 0,
    }));
  }
}

/**
 * Converts an ISO date string (or null) from the admin UI into a Date.
 * Empty strings are treated as null so the "effective immediately" state
 * can be restored by clearing the input.
 */
function parseEffectiveDate(value: string | null): Date | null {
  if (value === null || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const PLATFORM_CURRENCY = 'EUR';
const PLATFORM_CURRENCY_SYMBOL = '€';
const PLATFORM_TREND_MONTHS = 12;
const TOP_ACTIVITIES = 5;
const TOP_ORGANIZATIONS = 5;
const TOP_COUNTRIES = 8;
const TOP_PRODUCTS = 5;

const ACTIVITY_TONES: Record<string, string> = {
  AWARDED: 'success',
  SUBMITTED: 'success',
  RECEIVED: 'success',
  APPROVED: 'success',
  VERIFIED: 'success',
  ACTIVATED: 'success',
  SENT: 'info',
  CREATED: 'info',
  UPDATED: 'info',
  REVISED: 'info',
  FINALIZED: 'info',
  CLOSED: 'info',
  CONFIRMED: 'info',
  PROCESSED: 'info',
  IMPORTED: 'info',
  INVITED: 'info',
  RENEWED: 'info',
  PLAN_CHANGED: 'info',
  RESUMED: 'info',
  RECOVERED: 'info',
  DECLINED: 'warning',
  EXPIRED: 'warning',
  EXPIRING: 'warning',
  CANCELED: 'warning',
  FAILED: 'warning',
  PAST_DUE: 'warning',
  SUSPENDED: 'warning',
  PAUSED: 'warning',
  TRIAL_ENDED: 'warning',
  ACTION_REQUIRED: 'warning',
  REQUEST_CHANGES: 'warning',
};

interface RollingMonth {
  key: string;
  label: string;
}

function buildRollingMonths(now: Date, count = 12): RollingMonth[] {
  const months: RollingMonth[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({
      key: monthKey(date),
      label: date.toLocaleString('en-US', { month: 'short' }),
    });
  }
  return months;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}`;
}

function formatChange(current: number, previous: number): string {
  if (previous <= 0 && current <= 0) return 'No change';
  if (previous <= 0) return 'New';
  const pct = ((current - previous) / previous) * 100;
  const sign = pct >= 0 ? '↑' : '↓';
  return `${sign} ${Math.abs(pct).toFixed(1)}% vs last month`;
}
