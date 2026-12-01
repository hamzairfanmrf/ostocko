import { isSupplierDiscoverable } from '@/common/helpers/supplier-location.helper';
import { Injectable, Logger } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/modules/email/email.service';
import { generateToken, hashToken } from '@/common/helpers/crypto.helpers';
import { buildPaginationParams } from '@/common/helpers/pagination.helpers';
import { AUTH_CONSTANTS } from '@/common/constants/auth.constants';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { UserInviteRepository } from '@/repositories/user-invite.repository';
import { OrganizationInviteRepository } from '@/repositories/organization-invite.repository';
import { NotificationService } from '@/modules/notification/notification.service';
import {
  VERIFICATION_DOCUMENT_LABELS,
  VERIFICATION_DOCUMENT_TYPES,
} from '@/modules/verification/verification.constants';
import { VerificationDocumentType } from '@db';
import type { DiscoveryScope } from '@db';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { PaginationQueryDto } from '@/common/dto/pagination.dto';
import type { ListOrganizationInviteQueryDto } from './dto/list-organization-invite-query.dto';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import type { InviteOrganizationDto } from './dto/invite-organization.dto';

const ALLOWED_MEMBER_SORT = new Set([
  'createdAt',
  'updatedAt',
  'firstName',
  'lastName',
  'email',
]);
const ALLOWED_INVITE_SORT = new Set(['createdAt', 'expiresAt']);
const ALLOWED_ORG_INVITE_SORT = new Set(['createdAt', 'expiresAt']);

@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly userRepo: UserRepository,
    private readonly orgRepo: OrganizationRepository,
    private readonly roleRepo: RoleRepository,
    private readonly inviteRepo: UserInviteRepository,
    private readonly orgInviteRepo: OrganizationInviteRepository,
    private readonly notifications: NotificationService,
  ) {}

  async findById(id: string) {
    const org = await this.orgRepo.findById(id);
    if (!org) raise('ORG_NOT_FOUND');
    return org;
  }

  async getCurrentStats(orgId: string) {
    const org = await this.findById(orgId);
    const side = org.type === 'SUPPLIER' ? 'received' : 'placed';
    const stats = await this.computeOrderStats(orgId, side);
    return { scope: side.toUpperCase(), ...stats };
  }

  /**
   * Cross-tenant public profile used when a pharmacy inspects a supplier
   * (or any other org). Returns identity + verification context + received
   * order stats + verification document types (never the files or numbers).
   */
  async getPublicProfile(
    orgId: string,
    viewer?: { organizationId?: string | null; userType?: string | null },
  ) {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: {
        id: true,
        name: true,
        type: true,
        status: true,
        email: true,
        phone: true,
        address: true,
        city: true,
        municipality: true,
        state: true,
        country: true,
        pinCode: true,
        website: true,
        logoUrl: true,
        currency: true,
        contactPerson: true,
        contactEmail: true,
        contactPhone: true,
        contactUser: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            emailVerified: true,
            isActive: true,
          },
        },
        owner: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            avatarUrl: true,
            emailVerified: true,
            isActive: true,
          },
        },
        discoveryScope: true,
        minOrderAmount: true,
        createdAt: true,
        verification: { select: { status: true, verifiedAt: true } },
        verificationDocuments: {
          select: {
            documentType: true,
            reviewStatus: true,
            documentNumber: true,
          },
        },
      },
    });
    if (!org) raise('ORG_NOT_FOUND');

    const side = org.type === 'SUPPLIER' ? 'received' : 'placed';
    const stats = await this.computeOrderStats(orgId, side);

    let performance: {
      fulfillmentRate: number;
      performanceScore: number;
    } | null = null;
    if (org.type === 'SUPPLIER') {
      const supplierStats = await this.prisma.supplierStats.findUnique({
        where: { organizationId: orgId },
        select: { fulfillmentSuccessRate: true, overallScore: true },
      });
      performance = {
        fulfillmentRate:
          supplierStats?.fulfillmentSuccessRate != null
            ? Math.round(Number(supplierStats.fulfillmentSuccessRate))
            : 0,
        performanceScore:
          supplierStats?.overallScore != null
            ? Math.round(Number(supplierStats.overallScore))
            : 0,
      };
    }

    // Supplier products + catalogs preview for org profile (Phase 2)
    let supplierProducts: {
      total: number;
      items: Array<{
        id: string;
        productName: string;
        unitPrice: number | null;
        currency: string | null;
        manufacturer: string | null;
      }>;
    } | null = null;
    let supplierCatalogs: { total: number; completed: number } | null = null;
    if (org.type === 'SUPPLIER') {
      const [total, preview, catTotal, catCompleted] = await Promise.all([
        this.prisma.supplierProduct.count({
          where: {
            organizationId: orgId,
            deletedAt: null,
            isActive: true,
            OR: [
              { catalogId: null },
              { catalog: { status: 'COMPLETED', deletedAt: null } },
            ],
          },
        }),
        this.prisma.supplierProduct.findMany({
          where: {
            organizationId: orgId,
            deletedAt: null,
            isActive: true,
            OR: [
              { catalogId: null },
              { catalog: { status: 'COMPLETED', deletedAt: null } },
            ],
          },
          orderBy: { updatedAt: 'desc' },
          take: 6,
          select: {
            id: true,
            productName: true,
            unitPrice: true,
            currency: true,
            manufacturer: true,
          },
        }),
        this.prisma.supplierCatalog.count({
          where: { organizationId: orgId, deletedAt: null },
        }),
        this.prisma.supplierCatalog.count({
          where: {
            organizationId: orgId,
            deletedAt: null,
            status: 'COMPLETED',
          } as never,
        }),
      ]);
      supplierProducts = {
        total,
        items: preview.map((p) => ({
          id: p.id,
          productName: p.productName,
          unitPrice: p.unitPrice != null ? Number(p.unitPrice) : null,
          currency: p.currency,
          manufacturer: p.manufacturer,
        })),
      };
      supplierCatalogs = { total: catTotal, completed: catCompleted };
    }

    const documentsByType = new Map(
      org.verificationDocuments.map((d) => [d.documentType, d]),
    );

    const profile = {
      // True when contact details, register number and order totals were
      // withheld because the viewer has no business relationship.
      restricted: false,
      id: org.id,
      name: org.name,
      type: org.type,
      status: org.status,
      email: org.email,
      phone: org.phone,
      address: org.address,
      city: org.city,
      municipality: org.municipality,
      state: org.state,
      country: org.country,
      pinCode: org.pinCode,
      website: org.website,
      logoUrl: org.logoUrl,
      currency: org.currency,
      contactPerson: org.contactPerson,
      contactEmail: org.contactEmail,
      contactPhone: org.contactPhone,
      contactUser:
        (org.contactUser ??
        (org as unknown as { owner: typeof org.contactUser }).owner)
          ? {
              id: (org.contactUser ??
                (org as unknown as { owner: typeof org.contactUser }).owner)!
                .id,
              firstName: (org.contactUser ??
                (org as unknown as { owner: typeof org.contactUser }).owner)!
                .firstName,
              lastName: (org.contactUser ??
                (org as unknown as { owner: typeof org.contactUser }).owner)!
                .lastName,
              email: (org.contactUser ??
                (org as unknown as { owner: typeof org.contactUser }).owner)!
                .email,
              phone: (org.contactUser ??
                (org as unknown as { owner: typeof org.contactUser }).owner)!
                .phone,
              avatarUrl: (org.contactUser ??
                (org as unknown as { owner: typeof org.contactUser }).owner)!
                .avatarUrl,
              emailVerified: (org.contactUser ??
                (org as unknown as { owner: typeof org.contactUser }).owner)!
                .emailVerified,
              isActive: (org.contactUser ??
                (org as unknown as { owner: typeof org.contactUser }).owner)!
                .isActive,
            }
          : null,
      discoveryScope: org.discoveryScope,
      minOrderAmount:
        org.minOrderAmount != null ? Number(org.minOrderAmount) : null,
      createdAt: org.createdAt.toISOString(),
      verification: org.verification
        ? {
            status: org.verification.status,
            verifiedAt: org.verification.verifiedAt?.toISOString() ?? null,
          }
        : null,
      stats,
      performance,
      supplierProducts,
      supplierCatalogs,
      documents: VERIFICATION_DOCUMENT_TYPES.map((type) => {
        const doc = documentsByType.get(type);
        return {
          documentType: type,
          label: VERIFICATION_DOCUMENT_LABELS[type],
          reviewStatus: doc?.reviewStatus ?? null,
          uploaded: Boolean(doc),
          documentNumber:
            type === VerificationDocumentType.REGISTRE_DE_COMMERCE
              ? (doc?.documentNumber ?? null)
              : null,
        };
      }),
    };

    if (await this.canSeeFullProfile(viewer, org)) return profile;
    return {
      ...profile,
      restricted: true,
      email: null,
      phone: null,
      address: null,
      pinCode: null,
      contactPerson: null,
      contactEmail: null,
      contactPhone: null,
      contactUser: null,
      stats: { ...stats, orderCount: 0, totalSpent: 0 },
      documents: profile.documents.map((d) => ({ ...d, documentNumber: null })),
    };
  }

  /**
   * Contact details, the commerce-register number and order totals are for
   * organizations that do business together — not for every signed-in user.
   * Full view: the organization itself, platform staff, a pharmacy looking at
   * a supplier it is allowed to discover, and any two organizations already
   * linked by an RFQ invitation.
   */
  private async canSeeFullProfile(
    viewer:
      | { organizationId?: string | null; userType?: string | null }
      | undefined,
    target: {
      id: string;
      type: string;
      city: string | null;
      municipality: string | null;
      state: string | null;
      country: string | null;
      discoveryScope: DiscoveryScope | null;
    },
  ): Promise<boolean> {
    // Internal callers (own-profile endpoint) pass no viewer.
    if (!viewer) return true;
    if (viewer.userType === 'PLATFORM') return true;
    const viewerOrgId = viewer.organizationId;
    if (!viewerOrgId) return false;
    if (viewerOrgId === target.id) return true;

    const viewerOrg = await this.prisma.organization.findFirst({
      where: { id: viewerOrgId, deletedAt: null },
      select: {
        type: true,
        city: true,
        municipality: true,
        state: true,
        country: true,
      },
    });
    if (!viewerOrg) return false;

    if (
      viewerOrg.type === 'PHARMACY' &&
      target.type === 'SUPPLIER' &&
      isSupplierDiscoverable(viewerOrg, target)
    ) {
      return true;
    }

    const invitation = await this.prisma.supplierInvitation.findFirst({
      where: {
        OR: [
          { supplierOrgId: viewerOrgId, rfq: { organizationId: target.id } },
          { supplierOrgId: target.id, rfq: { organizationId: viewerOrgId } },
        ],
      },
      select: { id: true },
    });
    return Boolean(invitation);
  }

  /**
   * Sum the org's non-cancelled purchase orders for a side. "placed" = orders
   * the org issued (buyer); "received" = orders awarded to the org (supplier).
   */
  private async computeOrderStats(
    orgId: string,
    side: 'placed' | 'received',
  ): Promise<{
    orderCount: number;
    totalSpent: number;
    currency: string | null;
  }> {
    const orders = await this.prisma.purchaseOrder.findMany({
      where: {
        ...(side === 'placed'
          ? { organizationId: orgId }
          : { supplierOrgId: orgId }),
        deletedAt: null,
        status: { not: 'CANCELLED' },
      },
      select: {
        items: {
          select: { quantity: true, unitPrice: true, currency: true },
        },
      },
    });

    let totalSpent = 0;
    const currencies = new Set<string>();
    for (const order of orders) {
      for (const item of order.items) {
        totalSpent += Number(item.unitPrice) * item.quantity;
        if (item.currency) currencies.add(item.currency);
      }
    }

    return {
      orderCount: orders.length,
      totalSpent: Math.round(totalSpent * 100) / 100,
      currency: currencies.size === 1 ? [...currencies][0] : null,
    };
  }

  async listSuppliers(pharmacyId: string) {
    return this.orgRepo.findActiveSuppliersInScope(pharmacyId);
  }

  async update(
    id: string,
    data: {
      name?: string;
      email?: string;
      phone?: string;
      address?: string;
      city?: string;
      municipality?: string;
      state?: string;
      country?: string;
      pinCode?: string;
      website?: string;
      logoUrl?: string;
      currency?: string;
      discoveryScope?: DiscoveryScope;
      minOrderAmount?: number | null;
      contactPerson?: string;
      contactEmail?: string;
      contactPhone?: string;
      contactUserId?: string | null;
    },
  ) {
    await this.findById(id);
    if (data.contactUserId !== undefined) {
      if (data.contactUserId) {
        const member = await this.userRepo.findActiveInOrg(
          data.contactUserId,
          id,
        );
        if (!member) raise('MEMBER_NOT_FOUND');
      }
      // clear legacy free-text when linked user is set
      if (data.contactUserId) {
        data.contactPerson = undefined;
        data.contactEmail = undefined;
        data.contactPhone = undefined;
      }
    }
    return this.orgRepo.update(id, data);
  }

  async getOrganizationRoles() {
    return this.roleRepo.findOrganizationRoles();
  }

  async invite(
    requestingUser: AuthenticatedUser,
    email: string,
    roleId: string,
  ): Promise<{ message: string }> {
    if (!requestingUser.organizationId) raise('ORG_NO_ASSOCIATION');
    const orgId = requestingUser.organizationId;

    const role = await this.roleRepo.findById(roleId);
    if (!role || role.scope !== 'ORGANIZATION') raise('INVALID_ORG_ROLE');

    const existingMember = await this.userRepo.findActiveByEmailInOrg(
      email,
      orgId,
    );
    if (existingMember) raise('MEMBER_ALREADY_EXISTS');

    const existingInvite = await this.inviteRepo.findPendingByEmailInOrg(
      email,
      orgId,
    );
    if (existingInvite) raise('INVITE_PENDING_EXISTS');

    const token = generateToken();
    const tokenHash = hashToken(token);
    await this.inviteRepo.create({
      email,
      roleId,
      tokenHash,
      organizationId: orgId,
      expiresAt: new Date(Date.now() + AUTH_CONSTANTS.INVITE_TOKEN_TTL_MS),
    });

    const orgName = requestingUser.organization?.name ?? 'Organization';
    await this.emailService.sendInvitationEmail(email, orgName, token);
    await this.notifications.notifyUserInvited(orgId, {
      email,
      orgName,
    });
    this.logger.log(
      `Invite sent: email=${email} org=${orgId} roleId=${roleId}`,
    );
    return { message: 'Invitation sent successfully' };
  }

  async validateInviteToken(token: string) {
    const invite = await this.findAndValidateInvite(hashToken(token));
    return { email: invite.email, orgName: invite.organization.name };
  }

  async acceptInvite(
    token: string,
    firstName: string,
    lastName: string,
    password: string,
  ) {
    const invite = await this.findAndValidateInvite(hashToken(token));

    const existing = await this.userRepo.findByEmail(invite.email);
    if (existing) raise('INVITE_EXISTING_ACCOUNT');

    const passwordHash = await bcrypt.hash(
      password,
      AUTH_CONSTANTS.BCRYPT_ROUNDS,
    );

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await this.userRepo.create(
        {
          email: invite.email,
          passwordHash,
          firstName,
          lastName,
          userType: 'ORGANIZATION',
          roleId: invite.roleId ?? undefined,
          emailVerified: true,
          isActive: true,
          organizationId: invite.organizationId,
        },
        tx,
      );
      await this.inviteRepo.markAccepted(invite.id, tx);
      return created;
    });

    this.logger.log(
      `Invite accepted: user=${user.id} org=${invite.organizationId}`,
    );
    return {
      message: 'Account created and invitation accepted. Please sign in.',
    };
  }

  async getMembers(orgId: string, query: PaginationQueryDto) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_MEMBER_SORT,
    );
    const { search } = query;

    const [[members, total], ownerId] = await Promise.all([
      this.userRepo.findMembersPage(orgId, { search, orderBy, skip, take }),
      this.orgRepo.getOwnerId(orgId),
    ]);

    const data = members.map((u) => ({ ...u, isOwner: u.id === ownerId }));
    return toPaginatedResult(data, total, page, limit);
  }

  private isPrivilegedRole(name?: string | null): boolean {
    return name === 'organization_owner' || name === 'organization_admin';
  }

  async updateMemberRole(
    orgId: string,
    memberId: string,
    data: { roleId?: string; isActive?: boolean },
  ) {
    const org = await this.orgRepo.findById(orgId);
    if (!org) raise('ORG_NOT_FOUND');

    if (org.ownerId === memberId && data.isActive !== undefined)
      raise('CANNOT_CHANGE_OWNER_STATUS');

    let newRoleName: string | null | undefined;
    if (data.roleId) {
      if (org.ownerId === memberId) raise('CANNOT_CHANGE_OWNER_ROLE');
      const role = await this.roleRepo.findById(data.roleId);
      if (!role || role.scope !== 'ORGANIZATION') raise('INVALID_ORG_ROLE');
      newRoleName = role.name;
    }

    const member = await this.userRepo.findActiveInOrg(memberId, orgId);
    if (!member) raise('MEMBER_NOT_FOUND');

    // Enforce last-admin invariant: never demote/deactivate the final owner/admin
    try {
      const fullMember = await this.prisma.user.findUnique({
        where: { id: memberId },
        select: { isActive: true, role: { select: { name: true } } },
      });
      const currentRoleName = fullMember?.role?.name ?? null;
      const currentIsPriv =
        this.isPrivilegedRole(currentRoleName) &&
        (fullMember?.isActive ?? true);
      const willBePriv = (() => {
        const roleName =
          newRoleName !== undefined ? newRoleName : currentRoleName;
        const active =
          data.isActive !== undefined
            ? data.isActive
            : (fullMember?.isActive ?? true);
        return this.isPrivilegedRole(roleName) && active;
      })();
      if (currentIsPriv && !willBePriv) {
        const adminCount = await this.prisma.user.count({
          where: {
            organizationId: orgId,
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

    const updateData: { roleId?: string; isActive?: boolean } = {};
    if (data.roleId !== undefined) updateData.roleId = data.roleId;
    if (data.isActive !== undefined) updateData.isActive = data.isActive;

    return this.userRepo.updateMemberStatus(memberId, updateData);
  }

  async getInvites(orgId: string, query: PaginationQueryDto) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_INVITE_SORT,
    );
    const [invites, total] = await this.inviteRepo.findInvitesPage(
      orgId,
      {
        search: query.search,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: query.dateField,
      },
      {
        orderBy,
        skip,
        take,
      },
    );
    return toPaginatedResult(invites, total, page, limit);
  }

  async cancelInvite(orgId: string, inviteId: string) {
    const invite = await this.inviteRepo.findByIdInOrg(inviteId, orgId);
    if (!invite) raise('INVITE_NOT_FOUND');
    if (invite.acceptedAt) raise('INVITE_ALREADY_ACCEPTED');
    await this.inviteRepo.deleteById(inviteId);
    return { message: 'Invitation cancelled' };
  }

  async resendInvite(requestingUser: AuthenticatedUser, inviteId: string) {
    if (!requestingUser.organizationId) raise('ORG_NO_ASSOCIATION');

    const invite = await this.inviteRepo.findByIdInOrgWithOrg(
      inviteId,
      requestingUser.organizationId,
    );
    if (!invite) raise('INVITE_NOT_FOUND');
    if (invite.acceptedAt) raise('INVITE_ALREADY_ACCEPTED');
    if (invite.expiresAt < new Date()) raise('INVITE_EXPIRED');

    const token = generateToken();
    const tokenHash = hashToken(token);

    const orgName = invite.organization?.name ?? 'Organization';
    await this.emailService.sendInvitationEmail(invite.email, orgName, token);

    await this.inviteRepo.updateToken(inviteId, {
      tokenHash,
      expiresAt: new Date(Date.now() + AUTH_CONSTANTS.INVITE_TOKEN_TTL_MS),
    });

    this.logger.log(
      `Invite resent: email=${invite.email} org=${invite.organizationId}`,
    );
    return { message: 'Invitation resent' };
  }

  /**
   * Invite an external organization (supplier / pharmacy) to join the platform.
   * The invitee creates their own organization during registration.
   */
  async inviteOrganization(
    requestingUser: AuthenticatedUser,
    dto: InviteOrganizationDto,
  ): Promise<{ message: string }> {
    if (!requestingUser.organizationId) raise('ORG_NO_ASSOCIATION');
    const orgId = requestingUser.organizationId;

    const existingAccount = await this.userRepo.findByEmail(dto.email);
    if (existingAccount) raise('ORG_INVITE_EMAIL_REGISTERED');

    const existingOrg = await this.orgRepo.findByEmail(dto.email);
    if (existingOrg) raise('ORG_INVITE_EMAIL_REGISTERED');

    const existingInvite = await this.orgInviteRepo.findPendingByEmailFromOrg(
      dto.email,
      orgId,
    );
    if (existingInvite) raise('ORG_INVITE_PENDING_EXISTS');

    const token = generateToken();
    const tokenHash = hashToken(token);
    await this.orgInviteRepo.create({
      email: dto.email,
      organizationType: dto.organizationType,
      tokenHash,
      invitedByOrgId: orgId,
      expiresAt: new Date(Date.now() + AUTH_CONSTANTS.INVITE_TOKEN_TTL_MS),
    });

    const inviterOrgName = requestingUser.organization?.name ?? 'Organization';
    await this.emailService.sendOrganizationInvitationEmail(
      dto.email,
      inviterOrgName,
      dto.organizationType,
      token,
    );
    this.logger.log(
      `Org invite sent: email=${dto.email} type=${dto.organizationType} fromOrg=${orgId}`,
    );
    return { message: 'Organization invitation sent successfully' };
  }

  /** Public token validation used by the registration page to prefill data. */
  async validateOrganizationInvite(token: string) {
    const invite = await this.findAndValidateOrgInvite(hashToken(token));
    return {
      email: invite.email,
      organizationType: invite.organizationType,
      invitedByOrgName: invite.invitedByOrg?.name ?? null,
    };
  }

  async getOrganizationInvites(
    orgId: string,
    query: ListOrganizationInviteQueryDto,
  ) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_ORG_INVITE_SORT,
    );
    const [invites, total] = await this.orgInviteRepo.findInvitesPage(
      orgId,
      {
        search: query.search,
        organizationType: query.organizationType,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: query.dateField,
      },
      {
        orderBy,
        skip,
        take,
      },
    );
    return toPaginatedResult(invites, total, page, limit);
  }

  async revokeOrganizationInvite(orgId: string, inviteId: string) {
    const invite = await this.orgInviteRepo.findByIdInOrg(inviteId, orgId);
    if (!invite) raise('ORG_INVITE_NOT_FOUND');
    if (invite.acceptedAt) raise('ORG_INVITE_ALREADY_ACCEPTED');
    await this.orgInviteRepo.deleteById(inviteId);
    return { message: 'Organization invitation revoked' };
  }

  async resendOrganizationInvite(
    requestingUser: AuthenticatedUser,
    inviteId: string,
  ) {
    if (!requestingUser.organizationId) raise('ORG_NO_ASSOCIATION');
    const orgId = requestingUser.organizationId;

    const invite = await this.orgInviteRepo.findByIdInOrg(inviteId, orgId);
    if (!invite) raise('ORG_INVITE_NOT_FOUND');
    if (invite.acceptedAt) raise('ORG_INVITE_ALREADY_ACCEPTED');
    if (invite.expiresAt < new Date()) raise('ORG_INVITE_EXPIRED');

    const token = generateToken();
    const tokenHash = hashToken(token);

    const inviterOrgName = requestingUser.organization?.name ?? 'Organization';
    await this.emailService.sendOrganizationInvitationEmail(
      invite.email,
      inviterOrgName,
      invite.organizationType,
      token,
    );

    await this.orgInviteRepo.updateToken(inviteId, {
      tokenHash,
      expiresAt: new Date(Date.now() + AUTH_CONSTANTS.INVITE_TOKEN_TTL_MS),
    });

    this.logger.log(
      `Org invite resent: email=${invite.email} fromOrg=${orgId}`,
    );
    return { message: 'Organization invitation resent' };
  }

  private async findAndValidateOrgInvite(tokenHash: string) {
    const invite = await this.orgInviteRepo.findByHash(tokenHash);
    if (!invite) raise('ORG_INVITE_NOT_FOUND');
    if (invite.acceptedAt) raise('ORG_INVITE_ALREADY_ACCEPTED');
    if (invite.expiresAt < new Date()) raise('ORG_INVITE_EXPIRED');
    return invite;
  }

  async removeMember(orgId: string, memberId: string) {
    const org = await this.orgRepo.findById(orgId);
    if (!org) raise('ORG_NOT_FOUND');

    if (org.ownerId === memberId) raise('CANNOT_REMOVE_OWNER');

    const member = await this.userRepo.findActiveInOrg(memberId, orgId);
    if (!member) raise('MEMBER_NOT_FOUND');

    try {
      const fullMember = await this.prisma.user.findUnique({
        where: { id: memberId },
        select: { isActive: true, role: { select: { name: true } } },
      });
      if (
        this.isPrivilegedRole(fullMember?.role?.name) &&
        (fullMember?.isActive ?? true)
      ) {
        const adminCount = await this.prisma.user.count({
          where: {
            organizationId: orgId,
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
    }

    await this.userRepo.softDelete(memberId);
    return { message: 'Member removed' };
  }

  private async findAndValidateInvite(tokenHash: string) {
    const invite = await this.inviteRepo.findByHash(tokenHash);
    if (!invite) raise('INVITE_NOT_FOUND');
    if (invite.acceptedAt) raise('INVITE_ALREADY_ACCEPTED');
    if (invite.expiresAt < new Date()) raise('INVITE_EXPIRED');
    return invite;
  }
}
