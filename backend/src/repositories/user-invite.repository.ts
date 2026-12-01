import { Injectable } from '@nestjs/common';
import { Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import {
  buildDateRangeFilter,
  buildSearchFilter,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import type { Tx } from './types';

const INVITE_DATE_FIELDS = new Set(['createdAt', 'expiresAt']);

// ---------------------------------------------------------------------------
// Reusable select shapes
// ---------------------------------------------------------------------------

const INVITE_PAGE_SELECT = {
  id: true,
  email: true,
  expiresAt: true,
  createdAt: true,
  role: { select: { id: true, name: true } },
} as const;

const WITH_ORG_INCLUDE = {
  organization: { select: { name: true } },
} as const;

// ---------------------------------------------------------------------------
// Return type helpers
// ---------------------------------------------------------------------------

export type InviteItem = {
  id: string;
  email: string;
  expiresAt: Date;
  createdAt: Date;
  role: { id: string; name: string } | null;
};

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

@Injectable()
export class UserInviteRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Find a pending (not accepted, not expired) invite for an email in an org.
   * Used to guard against duplicate invites.
   */
  async findPendingByEmailInOrg(email: string, orgId: string) {
    return (
      (await this.prisma.userInvite.findFirst({
        where: {
          email,
          organizationId: orgId,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
      })) ?? null
    );
  }

  /**
   * Find an invite by its token hash, including the organization name.
   * Used during token validation and invite acceptance.
   */
  async findByHash(tokenHash: string) {
    return (
      (await this.prisma.userInvite.findUnique({
        where: { tokenHash },
        include: WITH_ORG_INCLUDE,
      })) ?? null
    );
  }

  /**
   * Find an invite by id scoped to an org (no relations).
   * Used for cancel / existence checks.
   */
  async findByIdInOrg(inviteId: string, orgId: string) {
    return (
      (await this.prisma.userInvite.findFirst({
        where: { id: inviteId, organizationId: orgId },
      })) ?? null
    );
  }

  /**
   * Find an invite by id scoped to an org, including the organization name.
   * Used by resendInvite so the org name is available for the email.
   */
  async findByIdInOrgWithOrg(inviteId: string, orgId: string) {
    return (
      (await this.prisma.userInvite.findFirst({
        where: { id: inviteId, organizationId: orgId },
        include: WITH_ORG_INCLUDE,
      })) ?? null
    );
  }

  /**
   * Return a page of pending invites for an org together with the total count.
   * findMany and count run in parallel.
   */
  async findInvitesPage(
    orgId: string,
    filters: {
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      dateField?: string;
    },
    opts: {
      orderBy:
        | Prisma.UserInviteOrderByWithRelationInput
        | Prisma.UserInviteOrderByWithRelationInput[];
      skip: number;
      take: number;
    },
  ): Promise<[InviteItem[], number]> {
    const where: Prisma.UserInviteWhereInput = {
      organizationId: orgId,
      acceptedAt: null,
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        resolveDateField(filters.dateField, INVITE_DATE_FIELDS),
      ) ?? {}),
    };

    const searchOr = buildSearchFilter(filters.search, ['email']);
    if (searchOr) {
      where.OR = searchOr;
    }

    const [rows, total] = await Promise.all([
      this.prisma.userInvite.findMany({
        where,
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
        select: INVITE_PAGE_SELECT,
      }),
      this.prisma.userInvite.count({ where }),
    ]);

    return [rows, total];
  }

  /** Create a new invite record. */
  async create(data: {
    email: string;
    roleId: string;
    tokenHash: string;
    organizationId: string;
    expiresAt: Date;
  }) {
    return this.prisma.userInvite.create({ data });
  }

  /**
   * Stamp acceptedAt to now, marking the invite as consumed.
   * Delegates to a transaction client when provided.
   */
  async markAccepted(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.userInvite.update({
      where: { id },
      data: { acceptedAt: new Date() },
    });
  }

  /** Rotate the token hash and expiry (used by resendInvite). */
  async updateToken(
    id: string,
    data: { tokenHash: string; expiresAt: Date },
  ): Promise<void> {
    await this.prisma.userInvite.update({ where: { id }, data });
  }

  /** Hard-delete an invite by id (used by cancelInvite). */
  async deleteById(id: string): Promise<void> {
    await this.prisma.userInvite.delete({ where: { id } });
  }
}
