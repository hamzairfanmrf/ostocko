import { Injectable } from '@nestjs/common';
import { OrganizationType, Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import {
  buildDateRangeFilter,
  buildSearchFilter,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import type { Tx } from './types';

const ORG_INVITE_DATE_FIELDS = new Set(['createdAt', 'expiresAt']);

// ---------------------------------------------------------------------------
// Reusable select shapes
// ---------------------------------------------------------------------------

const INVITE_PAGE_SELECT = {
  id: true,
  email: true,
  organizationType: true,
  expiresAt: true,
  createdAt: true,
} as const;

// ---------------------------------------------------------------------------
// Return type helpers
// ---------------------------------------------------------------------------

export type OrganizationInviteItem = {
  id: string;
  email: string;
  organizationType: string;
  expiresAt: Date;
  createdAt: Date;
};

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

@Injectable()
export class OrganizationInviteRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Find a pending (not accepted, not expired) invite for an email sent by an
   * org. Used to guard against duplicate invites.
   */
  async findPendingByEmailFromOrg(email: string, orgId: string) {
    return (
      (await this.prisma.organizationInvite.findFirst({
        where: {
          email,
          invitedByOrgId: orgId,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
      })) ?? null
    );
  }

  /** Find an invite by its token hash. Used during validation/acceptance. */
  async findByHash(tokenHash: string) {
    return (
      (await this.prisma.organizationInvite.findUnique({
        where: { tokenHash },
        include: { invitedByOrg: { select: { name: true } } },
      })) ?? null
    );
  }

  /**
   * Find an invite by id scoped to the org that sent it.
   * Used for revoke / resend.
   */
  async findByIdInOrg(inviteId: string, orgId: string) {
    return (
      (await this.prisma.organizationInvite.findFirst({
        where: { id: inviteId, invitedByOrgId: orgId },
      })) ?? null
    );
  }

  /**
   * Return a page of org invites sent by an org together with the total count.
   * findMany and count run in parallel.
   */
  async findInvitesPage(
    orgId: string,
    filters: {
      search?: string;
      organizationType?: OrganizationType;
      dateFrom?: string;
      dateTo?: string;
      dateField?: string;
    },
    opts: {
      orderBy:
        | Prisma.OrganizationInviteOrderByWithRelationInput
        | Prisma.OrganizationInviteOrderByWithRelationInput[];
      skip: number;
      take: number;
    },
  ): Promise<[OrganizationInviteItem[], number]> {
    const where: Prisma.OrganizationInviteWhereInput = {
      invitedByOrgId: orgId,
      ...(filters.organizationType && {
        organizationType: filters.organizationType,
      }),
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        resolveDateField(filters.dateField, ORG_INVITE_DATE_FIELDS),
      ) ?? {}),
    };

    const searchOr = buildSearchFilter(filters.search, ['email']);
    if (searchOr) {
      where.OR = searchOr;
    }

    const [rows, total] = await Promise.all([
      this.prisma.organizationInvite.findMany({
        where,
        orderBy: opts.orderBy,
        skip: opts.skip,
        take: opts.take,
        select: INVITE_PAGE_SELECT,
      }),
      this.prisma.organizationInvite.count({ where }),
    ]);

    return [rows, total];
  }

  /** Create a new invite record. */
  async create(data: {
    email: string;
    organizationType: OrganizationType;
    tokenHash: string;
    invitedByOrgId: string;
    expiresAt: Date;
  }) {
    return this.prisma.organizationInvite.create({ data });
  }

  /**
   * Stamp acceptedAt to now, marking the invite as consumed.
   * Delegates to a transaction client when provided.
   */
  async markAccepted(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.organizationInvite.update({
      where: { id },
      data: { acceptedAt: new Date() },
    });
  }

  /**
   * Mark every pending, unexpired invite for an email as accepted.
   * Several orgs may invite the same address; when the invitee registers via
   * one of the links, the others must not linger as ghost pendings — every
   * inviting org sees the outcome, and the accepted invites double as the
   * many-to-many record of who brought the new org onto the platform.
   */
  async acceptAllPendingForEmail(email: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.organizationInvite.updateMany({
      where: {
        email: { equals: email, mode: 'insensitive' },
        acceptedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { acceptedAt: new Date() },
    });
  }

  /** Rotate the token hash and expiry (used by resend). */
  async updateToken(
    id: string,
    data: { tokenHash: string; expiresAt: Date },
  ): Promise<void> {
    await this.prisma.organizationInvite.update({ where: { id }, data });
  }

  /** Hard-delete an invite by id (used by revoke). */
  async deleteById(id: string): Promise<void> {
    await this.prisma.organizationInvite.delete({ where: { id } });
  }
}
