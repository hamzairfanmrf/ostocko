import { Injectable } from '@nestjs/common';
import { NotificationChannel, NotificationType, Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import {
  buildDateRangeFilter,
  buildSearchFilter,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import type { Tx } from './types';

const NOTIFICATION_DATE_FIELDS = new Set(['createdAt']);

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------

export interface CreateNotificationInput {
  type: NotificationType;
  channel: NotificationChannel;
  title: string;
  message: string;
  organizationId: string;
  userId: string;
  data?: Prisma.InputJsonValue;
  emailSent?: boolean;
  emailSentAt?: Date;
}

/** A user's stored email preference row for one notification type. */
export interface EmailPreferenceRow {
  type: NotificationType;
  enabled: boolean;
}

/** A pending row that still needs its (aggregated) email dispatched. */
export interface PendingEmailRow {
  id: string;
  type: NotificationType;
  userId: string;
  organizationId: string;
  user: { email: string };
  data: Prisma.JsonValue;
}

const LIST_SELECT = {
  id: true,
  userId: true,
  type: true,
  channel: true,
  title: true,
  message: true,
  data: true,
  isRead: true,
  readAt: true,
  createdAt: true,
} as const;

@Injectable()
export class NotificationRepository {
  constructor(private readonly prisma: PrismaService) {}

  // ---------- writes --------------------------------------------------------

  /** Create one notification. */
  async create(data: CreateNotificationInput, tx?: Tx) {
    const client = tx ?? this.prisma;
    return client.notification.create({ data });
  }

  /**
   * Fan a single event out to many recipients (org admins). Returns the
   * created rows so the caller can dispatch immediate emails. When
   * `channelsByUserId` is supplied, a recipient's channel is overridden —
   * used to honor per-user email preferences (email opted-out → IN_APP).
   */
  async createForUsers(
    userIds: string[],
    base: Omit<CreateNotificationInput, 'userId'>,
    opts: { channelsByUserId?: Record<string, NotificationChannel> } = {},
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.notification.createManyAndReturn({
      data: userIds.map((userId) => ({
        ...base,
        userId,
        channel: opts.channelsByUserId?.[userId] ?? base.channel,
      })),
      select: LIST_SELECT,
    });
  }

  async markEmailSent(ids: string[], when: Date, tx?: Tx): Promise<void> {
    if (ids.length === 0) return;
    const client = tx ?? this.prisma;
    await client.notification.updateMany({
      where: { id: { in: ids } },
      data: { emailSent: true, emailSentAt: when },
    });
  }

  // ---------- in-app reads --------------------------------------------------

  /** A page of a user's notifications with optional type / read / search /
   * date-range filters, ordered server-side, with total count. */
  async findForUserPage(
    userId: string,
    filters: {
      type?: NotificationType;
      isRead?: string;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      dateField?: string;
      orderBy: Record<string, 'asc' | 'desc'>;
    },
    opts: { skip: number; take: number },
  ): Promise<
    [
      Array<Prisma.NotificationGetPayload<{ select: typeof LIST_SELECT }>>,
      number,
    ]
  > {
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(filters.type && { type: filters.type }),
      ...(filters.isRead !== undefined && {
        isRead: filters.isRead === 'true',
      }),
      ...(buildDateRangeFilter(
        filters.dateFrom,
        filters.dateTo,
        resolveDateField(filters.dateField, NOTIFICATION_DATE_FIELDS),
      ) ?? {}),
    };

    const searchOr = buildSearchFilter(filters.search, ['title', 'message']);
    if (searchOr) {
      where.OR = searchOr;
    }

    return Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: filters.orderBy,
        skip: opts.skip,
        take: opts.take,
        select: LIST_SELECT,
      }),
      this.prisma.notification.count({ where }),
    ]);
  }

  async countUnread(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { userId, isRead: false },
    });
  }

  /** Mark a single notification read. Returns the number of rows affected. */
  async markRead(id: string, userId: string): Promise<number> {
    const { count } = await this.prisma.notification.updateMany({
      where: { id, userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return count;
  }

  async markAllRead(userId: string): Promise<number> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return count;
  }

  // ---------- email aggregation support ------------------------------------

  /**
   * Notifications whose email delivery is aggregated (quotation received /
   * updated) and not yet sent. The scheduler groups these per recipient + RFQ.
   */
  async findPendingAggregatable(limit = 500): Promise<PendingEmailRow[]> {
    return this.prisma.notification.findMany({
      where: {
        emailSent: false,
        channel: { in: [NotificationChannel.EMAIL, NotificationChannel.BOTH] },
        type: {
          in: [
            NotificationType.QUOTATION_RECEIVED,
            NotificationType.QUOTATION_UPDATED,
          ],
        },
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id: true,
        type: true,
        userId: true,
        organizationId: true,
        data: true,
        user: { select: { email: true } },
      },
    });
  }

  /**
   * Whether an expiring-deadline reminder has already been emitted for a given
   * (RFQ, supplier) pair. Keyed per supplier — not per RFQ — so a scan that dies
   * partway through an RFQ's suppliers still reminds the rest on the next run.
   * The recipient org is the supplier, so `organizationId` carries it.
   */
  async existsExpiringForRfqSupplier(
    rfqId: string,
    supplierOrgId: string,
  ): Promise<boolean> {
    const found = await this.prisma.notification.findFirst({
      where: {
        type: NotificationType.RFQ_EXPIRING,
        organizationId: supplierOrgId,
        data: { path: ['rfqId'], equals: rfqId },
      },
      select: { id: true },
    });
    return found !== null;
  }

  /**
   * Whether a deadline reminder of the given verification type has already been
   * emitted for an organization. Used by the verification scheduler so a daily
   * run never spams admins with repeated approaching/expired reminders.
   */
  async existsVerificationDeadlineNotice(
    orgId: string,
    type: NotificationType,
  ): Promise<boolean> {
    const found = await this.prisma.notification.findFirst({
      where: { type, organizationId: orgId },
      select: { id: true },
    });
    return found !== null;
  }

  // ---------- email preferences ---------------------------------------------

  /** A user's stored email preferences (rows only, defaults implied). */
  async findEmailPreferences(userId: string): Promise<EmailPreferenceRow[]> {
    return this.prisma.userEmailPreference.findMany({
      where: { userId },
      select: { type: true, enabled: true },
    });
  }

  /**
   * Which users have disabled email for `types`. Absence of a row means the
   * default (enabled), so only explicit `enabled: false` rows are returned.
   */
  async findDisabledEmailTypes(
    userIds: string[],
    types: NotificationType[],
  ): Promise<Map<string, Set<NotificationType>>> {
    if (userIds.length === 0 || types.length === 0) return new Map();

    const rows = await this.prisma.userEmailPreference.findMany({
      where: {
        userId: { in: userIds },
        type: { in: types },
        enabled: false,
      },
      select: { userId: true, type: true },
    });

    const map = new Map<string, Set<NotificationType>>();
    for (const row of rows) {
      const set = map.get(row.userId) ?? new Set<NotificationType>();
      set.add(row.type);
      map.set(row.userId, set);
    }
    return map;
  }

  /** Upsert one email preference (defaults to enabled on first insert). */
  async upsertEmailPreference(
    userId: string,
    type: NotificationType,
    enabled: boolean,
  ): Promise<void> {
    await this.prisma.userEmailPreference.upsert({
      where: { userId_type: { userId, type } },
      create: { userId, type, enabled },
      update: { enabled },
    });
  }

  /**
   * Whether an expiring-subscription reminder has already been emitted for a
   * subscription. Keyed on the notification data path so a daily scan never
   * spams admins once a subscription has been warned.
   */
  async existsExpiringSubscriptionNotice(
    subscriptionId: string,
    orgId: string,
  ): Promise<boolean> {
    const found = await this.prisma.notification.findFirst({
      where: {
        type: NotificationType.SUBSCRIPTION_EXPIRING,
        organizationId: orgId,
        data: { path: ['subscriptionId'], equals: subscriptionId },
      },
      select: { id: true },
    });
    return found !== null;
  }
}
