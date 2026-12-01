import { Injectable } from '@nestjs/common';
import { Prisma, UserType } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { buildDateRangeFilter } from '@/common/helpers/pagination.helpers';
import type { Tx } from './types';

const MEMBER_DETAIL_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  userType: true,
  isActive: true,
  role: { select: { id: true, name: true } },
  createdAt: true,
  lastLoginAt: true,
} as const;

// ---------------------------------------------------------------------------
// Reusable select shapes
// ---------------------------------------------------------------------------

const MEMBER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  userType: true,
  isActive: true,
  role: { select: { id: true, name: true } },
  createdAt: true,
} as const;

const PROFILE_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  userType: true,
  isActive: true,
  emailVerified: true,
  lastLoginAt: true,
  createdAt: true,
  passwordHash: true,
  organizationId: true,
  roleId: true,
  deletedAt: true,
  updatedAt: true,
  avatarUrl: true,
  organization: {
    select: {
      id: true,
      name: true,
      slug: true,
      type: true,
      status: true,
      logoUrl: true,
      verification: { select: { status: true } },
    },
  },
  role: {
    select: {
      id: true,
      name: true,
      scope: true,
      rolePermissions: {
        include: {
          permission: { select: { key: true, description: true } },
        },
      },
    },
  },
} as const;

const UPDATE_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  userType: true,
  isActive: true,
  role: { select: { id: true, name: true } },
  updatedAt: true,
} as const;

const MEMBER_STATUS_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  isActive: true,
  role: { select: { id: true, name: true } },
} as const;

const ADMIN_USER_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  userType: true,
  isActive: true,
  emailVerified: true,
  lastLoginAt: true,
  createdAt: true,
  organization: { select: { id: true, name: true } },
  role: { select: { id: true, name: true, scope: true } },
} as const;

const ADMIN_USER_DETAIL_SELECT = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  userType: true,
  isActive: true,
  emailVerified: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  organization: { select: { id: true, name: true } },
  role: { select: { id: true, name: true, scope: true } },
} as const;

// ---------------------------------------------------------------------------
// Return type helpers
// ---------------------------------------------------------------------------

export type MemberItem = {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  userType: string;
  isActive: boolean;
  role: { id: string; name: string } | null;
  createdAt: Date;
};

export type AdminUserItem = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: string;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: Date | null;
  createdAt: Date;
  organization: { id: string; name: string } | null;
  role: { id: string; name: string; scope: string } | null;
};

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- single-field lookups (no deletedAt filter) -------------------

  /** Find by id with no soft-delete filter. Used for admin operations on any user. */
  async findById(id: string) {
    return (await this.prisma.user.findUnique({ where: { id } })) ?? null;
  }

  /** Find by email without any soft-delete filter (for email uniqueness checks). */
  async findByEmail(email: string) {
    return (await this.prisma.user.findUnique({ where: { email } })) ?? null;
  }

  /** Lightweight email lookup by id, used for single-user notifications. */
  async findEmailById(id: string): Promise<{
    id: string;
    email: string;
    organizationId: string | null;
  } | null> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, organizationId: true },
    });
    return user ?? null;
  }

  // ---------- active-only lookups ------------------------------------------

  /**
   * Find an active user by email (and optionally userType).
   * Includes organization and role — used by the login flow.
   */
  async findActiveByEmail(email: string, userType?: UserType) {
    return (
      this.prisma.user.findUnique({
        where: {
          email,
          deletedAt: null,
          ...(userType && { userType }),
        },
        include: { organization: true, role: true },
      }) ?? null
    );
  }

  /** Find an active user by id (base fields only). */
  async findActiveById(id: string) {
    return (
      this.prisma.user.findUnique({ where: { id, deletedAt: null } }) ?? null
    );
  }

  /**
   * Find an active user by id with full org / role / rolePermissions.
   * Used by getMe and updateProfile.
   */
  async findActiveByIdWithProfile(id: string) {
    return (
      this.prisma.user.findUnique({
        where: { id, deletedAt: null },
        select: PROFILE_SELECT,
      }) ?? null
    );
  }

  /** Find an active user scoped to a specific organisation. */
  async findActiveInOrg(userId: string, orgId: string) {
    return (
      (await this.prisma.user.findFirst({
        where: { id: userId, organizationId: orgId, deletedAt: null },
      })) ?? null
    );
  }

  /** Find an active org member by id with the detail projection (includes lastLoginAt). */
  async findMemberByIdInOrg(userId: string, orgId: string) {
    return (
      (await this.prisma.user.findFirst({
        where: { id: userId, organizationId: orgId, deletedAt: null },
        select: MEMBER_DETAIL_SELECT,
      })) ?? null
    );
  }

  /** Find an active user by email scoped to a specific organisation (invite duplicate check). */
  async findActiveByEmailInOrg(email: string, orgId: string) {
    return (
      (await this.prisma.user.findFirst({
        where: { email, organizationId: orgId, deletedAt: null },
      })) ?? null
    );
  }

  /**
   * Find any user (across all orgs) by email without an orgId filter.
   * Used by acceptInvite to detect an existing account.
   */
  async findActiveInOrgAny(email: string) {
    return (await this.prisma.user.findFirst({ where: { email } })) ?? null;
  }

  /**
   * Active organization administrators for an org — the notification
   * recipients for Phase 2.3 org-level events. Matches users carrying the
   * `organization_admin` role (which the org owner also holds).
   */
  async findOrgAdmins(
    orgId: string,
  ): Promise<Array<{ id: string; email: string; firstName: string }>> {
    return this.prisma.user.findMany({
      where: {
        organizationId: orgId,
        deletedAt: null,
        isActive: true,
        role: { name: 'organization_admin' },
      },
      select: { id: true, email: true, firstName: true },
    });
  }

  // ---------- paginated list queries ----------------------------------------

  /**
   * Return a page of org members together with the total count.
   * findMany and count run in parallel.
   */
  async findMembersPage(
    orgId: string,
    opts: {
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      dateField?: string;
      orderBy:
        | Prisma.UserOrderByWithRelationInput
        | Prisma.UserOrderByWithRelationInput[];
      skip: number;
      take: number;
    },
  ): Promise<[MemberItem[], number]> {
    const where: Prisma.UserWhereInput = {
      organizationId: orgId,
      deletedAt: null,
      ...(buildDateRangeFilter(opts.dateFrom, opts.dateTo, opts.dateField) ??
        {}),
      ...(opts.search && {
        OR: [
          { firstName: { contains: opts.search, mode: 'insensitive' } },
          { lastName: { contains: opts.search, mode: 'insensitive' } },
          { email: { contains: opts.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
        select: MEMBER_SELECT,
      }),
      this.prisma.user.count({ where }),
    ]);

    return [rows, total];
  }

  /**
   * Return a page of users for the admin panel together with the total count.
   * Supports optional search and userType filter.
   */
  async findUsersAdminPage(
    filters: {
      search?: string;
      userType?: UserType;
      isActive?: boolean;
      dateFrom?: string;
      dateTo?: string;
      dateField?: string;
    },
    opts: {
      orderBy:
        | Prisma.UserOrderByWithRelationInput
        | Prisma.UserOrderByWithRelationInput[];
      skip: number;
      take: number;
    },
  ): Promise<[AdminUserItem[], number]> {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        filters.dateField,
      ) ?? {}),
      ...(filters.userType && { userType: filters.userType }),
      ...(filters.isActive !== undefined && { isActive: filters.isActive }),
      ...(filters.search && {
        OR: [
          { firstName: { contains: filters.search, mode: 'insensitive' } },
          { lastName: { contains: filters.search, mode: 'insensitive' } },
          { email: { contains: filters.search, mode: 'insensitive' } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
        select: ADMIN_USER_SELECT,
      }),
      this.prisma.user.count({ where }),
    ]);

    return [rows, total];
  }

  // ---------- admin single-record lookup ------------------------------------

  /**
   * Find a user by id for admin use (no deletedAt filter).
   * Returns null when not found.
   */
  async findByIdForAdmin(id: string) {
    return (
      (await this.prisma.user.findUnique({
        where: { id },
        select: ADMIN_USER_DETAIL_SELECT,
      })) ?? null
    );
  }

  // ---------- write operations ----------------------------------------------

  /** Base create — delegates to a transaction client when provided. */
  async create(data: Prisma.UserUncheckedCreateInput, tx?: Tx) {
    const client = tx ?? this.prisma;
    return client.user.create({ data });
  }

  /**
   * Create a new member and return the member-list projection.
   * Delegates to a transaction client when provided.
   */
  async createMember(
    data: {
      email: string;
      passwordHash: string;
      firstName: string;
      lastName: string;
      userType: UserType;
      roleId?: string | null;
      organizationId?: string | null;
      emailVerified: boolean;
      isActive: boolean;
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.user.create({
      data: {
        email: data.email,
        passwordHash: data.passwordHash,
        firstName: data.firstName,
        lastName: data.lastName,
        userType: data.userType,
        ...(data.roleId != null && { roleId: data.roleId }),
        ...(data.organizationId != null && {
          organizationId: data.organizationId,
        }),
        emailVerified: data.emailVerified,
        isActive: data.isActive,
      },
      select: MEMBER_SELECT,
    });
  }

  /** Update user fields and return the update projection. */
  async update(
    id: string,
    data: {
      firstName?: string;
      lastName?: string;
      email?: string;
      isActive?: boolean;
      roleId?: string;
    },
  ) {
    return this.prisma.user.update({
      where: { id },
      data,
      select: UPDATE_SELECT,
    });
  }

  /** Update role / isActive for an org member and return the status projection. */
  async updateMemberStatus(
    id: string,
    data: { roleId?: string; isActive?: boolean },
  ) {
    return this.prisma.user.update({
      where: { id },
      data,
      select: MEMBER_STATUS_SELECT,
    });
  }

  /**
   * Update first/last name and return the full profile projection.
   * Delegates to a transaction client when provided.
   */
  async updateProfile(
    id: string,
    data: {
      firstName?: string;
      lastName?: string;
      avatarUrl?: string;
      phone?: string;
    },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.user.update({
      where: { id },
      data,
      select: PROFILE_SELECT,
    });
  }

  /** Stamp lastLoginAt to now (fire-and-forget — returns void). */
  async touchLastLogin(id: string): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { lastLoginAt: new Date() },
    });
  }

  /** Update the passwordHash field. Delegates to a transaction client when provided. */
  async updatePassword(
    id: string,
    passwordHash: string,
    tx?: Tx,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    await client.user.update({ where: { id }, data: { passwordHash } });
  }

  /** Mark the user's email as verified. Delegates to a transaction client when provided. */
  async setEmailVerified(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.user.update({ where: { id }, data: { emailVerified: true } });
  }

  /** Record a verification resend request: bump the counter, stamp the time. */
  async bumpVerificationResend(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.user.update({
      where: { id },
      data: {
        verificationResendCount: { increment: 1 },
        verificationResendLastAt: new Date(),
      },
    });
  }

  /** Reset the verification-resend escalation streak (fresh token / verified). */
  async resetVerificationResend(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.user.update({
      where: { id },
      data: { verificationResendCount: 0, verificationResendLastAt: null },
    });
  }

  /** Soft-delete a user by stamping deletedAt. */
  async softDelete(id: string): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
}
