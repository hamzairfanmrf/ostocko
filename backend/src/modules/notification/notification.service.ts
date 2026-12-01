import { Injectable, Logger, type MessageEvent } from '@nestjs/common';
import { filter, Observable, Subject } from 'rxjs';
import {
  NotificationChannel,
  NotificationType,
  Prisma,
  SubscriptionHistoryEventType,
  SupplierInvitationStatus,
} from '@db';
import {
  NotificationRepository,
  type PendingEmailRow,
} from '@/repositories/notification.repository';
import { UserRepository } from '@/repositories/user.repository';
import { RfqRepository } from '@/repositories/rfq.repository';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/modules/email/email.service';
import { getMissingProfileFields } from '@/common/helpers/profile-completion.helper';
import type {
  NotificationEmailData,
  QuotationDigestGroup,
} from '@/modules/email/templates';

/**
 * How an event's email is delivered:
 * - `immediate`   send a branded email per recipient right away
 * - `aggregated`  persist in-app now; the scheduler batches a digest email
 * - `in_app_only` no email at all (in-app notification only)
 */
export type EmailMode = 'immediate' | 'aggregated' | 'in_app_only';

export interface NotifyOrgAdminsInput {
  organizationId: string;
  type: NotificationType;
  title: string;
  message: string;
  data?: NotificationEmailData;
  emailMode: EmailMode;
}

/** A recipient that may hold an email address (org admin, individual user). */
interface Recipient {
  id: string;
  email: string;
}

/** One event pushed down the SSE stream to a single user's client(s). */
export interface NotificationStreamEvent {
  userId: string;
  kind: 'notification' | 'read' | 'read-all';
  data: string | object;
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Central dispatcher for Phase 2.3 notifications. Persists in-app notifications
 * for an organization's administrators and routes the matching branded email
 * (immediate, aggregated, or none). Every path is resilient: a failure to
 * notify never propagates into the triggering business transaction — it is
 * logged so the operational action still succeeds.
 */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  /** Server-sent stream of per-user notification events (backed by {@link streamForUser}). */
  private readonly events$ = new Subject<NotificationStreamEvent>();

  constructor(
    private readonly notifRepo: NotificationRepository,
    private readonly userRepo: UserRepository,
    private readonly rfqRepo: RfqRepository,
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
  ) {}

  // -------------------------------------------------------------------------
  // Core dispatch
  // -------------------------------------------------------------------------

  async notifyOrgAdmins(input: NotifyOrgAdminsInput): Promise<void> {
    try {
      const admins = await this.userRepo.findOrgAdmins(input.organizationId);
      if (admins.length === 0) {
        this.logger.warn(
          `No org admins for org=${input.organizationId}; skipping ${input.type}`,
        );
        return;
      }
      await this.notify(admins, input, 'org admins', input.organizationId);
    } catch (err) {
      this.logger.error(
        `Notification dispatch failed for ${input.type} org=${input.organizationId}: ${errMessage(err)}`,
      );
    }
  }

  /**
   * Fan an event out to a specific set of recipients (used for events that
   * concern a single user, e.g. email verified). Honors email preferences.
   */
  async notifyUsers(
    recipients: Recipient[],
    input: NotifyOrgAdminsInput,
  ): Promise<void> {
    if (recipients.length === 0) return;
    try {
      await this.notify(recipients, input, 'users', input.organizationId);
    } catch (err) {
      this.logger.error(
        `Notification dispatch failed for ${input.type} org=${input.organizationId}: ${errMessage(err)}`,
      );
    }
  }

  private async notify(
    targets: Recipient[],
    input: NotifyOrgAdminsInput,
    scope: string,
    organizationId: string,
  ): Promise<void> {
    const userIds = targets.map((t) => t.id);

    // Honor per-user email preferences: opted-out users get an IN_APP row only.
    const disabled = await this.notifRepo.findDisabledEmailTypes(userIds, [
      input.type,
    ]);
    const channelsByUserId: Record<string, NotificationChannel> = {};
    const emailTargets: Recipient[] = [];
    for (const target of targets) {
      if (disabled.get(target.id)?.has(input.type)) {
        channelsByUserId[target.id] = NotificationChannel.IN_APP;
      } else {
        emailTargets.push(target);
      }
    }

    const rows = await this.notifRepo.createForUsers(
      userIds,
      {
        type: input.type,
        channel:
          input.emailMode === 'in_app_only'
            ? NotificationChannel.IN_APP
            : NotificationChannel.BOTH,
        title: input.title,
        message: input.message,
        organizationId,
        data: input.data ? toJson(input.data) : undefined,
      },
      { channelsByUserId },
    );

    for (const row of rows) {
      this.events$.next({
        userId: row.userId,
        kind: 'notification',
        data: row,
      });
    }

    if (input.emailMode === 'immediate' && emailTargets.length > 0) {
      await this.dispatchImmediate(
        input.type,
        input.data ?? {},
        emailTargets,
        rows,
      );
    }
  }

  private async dispatchImmediate(
    type: NotificationType,
    data: NotificationEmailData,
    admins: Array<{ id: string; email: string }>,
    rows: Array<{ id: string; userId: string }>,
  ): Promise<void> {
    const rowByUser = new Map(rows.map((r) => [r.userId, r.id]));
    const sentIds: string[] = [];

    for (const admin of admins) {
      try {
        await this.email.sendNotificationEmail(admin.email, type, data);
        const id = rowByUser.get(admin.id);
        if (id) sentIds.push(id);
      } catch (err) {
        this.logger.error(
          `Email send failed to ${admin.email} for ${type}: ${errMessage(err)}`,
        );
      }
    }

    // Delivery is at-least-once: the email is sent before the row is flagged, so
    // if markEmailSent fails the email may resend on a later pass. We prefer a
    // rare duplicate over a silently dropped notification.
    await this.notifRepo.markEmailSent(sentIds, new Date());
  }

  // -------------------------------------------------------------------------
  // Event helpers (called from feature services at their hook points)
  // -------------------------------------------------------------------------

  /** RFQ sent → invited supplier org admins (immediate). */
  async notifyRfqInvitation(
    supplierOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    const isUrgent = data.rfqType === 'URGENT';
    await this.notifyOrgAdmins({
      organizationId: supplierOrgId,
      type: NotificationType.REQUEST_SENT,
      title: isUrgent
        ? 'Urgent: Immediate quotation required'
        : 'New request for quotation',
      message: isUrgent
        ? `${data.actorOrgName ?? 'A pharmacy'} has placed an urgent order requiring immediate attention.`
        : `You have been invited to quote on ${data.rfqNumber ?? 'a request'}.`,
      data,
      emailMode: 'immediate',
    });
  }

  /**
   * Send portal invitation email to an external supplier.
   * External suppliers are not platform users, so this sends directly
   * via email service rather than through notifyOrgAdmins.
   */
  async notifyExternalSupplierRfqInvitation(
    externalInvitationId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    try {
      const invitation =
        await this.prisma.externalSupplierInvitation.findUnique({
          where: { id: externalInvitationId },
          select: {
            token: true,
            externalSupplier: { select: { name: true, email: true } },
            rfq: { select: { organization: { select: { name: true } } } },
          },
        });
      if (!invitation) {
        this.logger.warn(
          `External invitation ${externalInvitationId} not found; skipping email`,
        );
        return;
      }

      const email = invitation.externalSupplier.email;
      if (!email) {
        this.logger.warn(
          `External supplier ${invitation.externalSupplier.name} has no email; skipping`,
        );
        return;
      }

      const enriched = {
        ...data,
        actorOrgName: data.actorOrgName ?? invitation.rfq.organization.name,
      };

      await this.email.sendExternalSupplierInvitationEmail(
        email,
        enriched,
        invitation.token,
      );

      this.logger.log(
        `Portal invitation sent to ${email} for external invitation ${externalInvitationId}`,
      );
    } catch (err) {
      this.logger.error(
        `External supplier invitation email failed for ${externalInvitationId}: ${errMessage(err)}`,
      );
    }
  }

  /** Supplier declined → pharmacy org admins (immediate). */
  async notifySupplierDeclined(
    pharmacyOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId: pharmacyOrgId,
      type: NotificationType.SUPPLIER_DECLINED,
      title: 'A supplier declined your RFQ',
      message: `${data.actorOrgName ?? 'A supplier'} declined ${data.rfqNumber ?? 'your RFQ'}.`,
      data,
      emailMode: 'immediate',
    });
  }

  /** Quotation submitted → pharmacy org admins (aggregated email). */
  async notifyQuotationReceived(
    pharmacyOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    const isUrgent = data.rfqType === 'URGENT';
    await this.notifyOrgAdmins({
      organizationId: pharmacyOrgId,
      type: NotificationType.QUOTATION_RECEIVED,
      title: isUrgent
        ? 'Urgent: New quotation received'
        : 'New quotation received',
      message: isUrgent
        ? `${data.actorOrgName ?? 'A supplier'} responded to your urgent order ${data.rfqNumber ?? ''}.`
        : `${data.actorOrgName ?? 'A supplier'} submitted a quotation for ${data.rfqNumber ?? 'your RFQ'}.`,
      data,
      emailMode: 'aggregated',
    });
  }

  /** Quotation updated → pharmacy org admins (aggregated email). */
  async notifyQuotationUpdated(
    pharmacyOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    const isUrgent = data.rfqType === 'URGENT';
    await this.notifyOrgAdmins({
      organizationId: pharmacyOrgId,
      type: NotificationType.QUOTATION_UPDATED,
      title: isUrgent ? 'Urgent: Quotation updated' : 'A quotation was updated',
      message: isUrgent
        ? `${data.actorOrgName ?? 'A supplier'} updated their quotation on your urgent order ${data.rfqNumber ?? ''}.`
        : `${data.actorOrgName ?? 'A supplier'} updated a quotation for ${data.rfqNumber ?? 'your RFQ'}.`,
      data,
      emailMode: 'aggregated',
    });
  }

  /** Supplier awarded → awarded supplier org admins (immediate). */
  async notifySupplierAwarded(
    supplierOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId: supplierOrgId,
      type: NotificationType.SUPPLIER_AWARDED,
      title: "You've been awarded",
      message: `${data.actorOrgName ?? 'A pharmacy'} awarded you on ${data.rfqNumber ?? 'an RFQ'}.`,
      data,
      emailMode: 'immediate',
    });
  }

  /** Procurement closed → awarded supplier org admins (immediate). */
  async notifyProcurementClosed(
    supplierOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId: supplierOrgId,
      type: NotificationType.PROCUREMENT_CLOSED,
      title: 'Procurement closed',
      message: data.forced
        ? `Procurement for ${data.rfqNumber ?? 'an RFQ'} was closed with deliveries still outstanding.`
        : `Procurement for ${data.rfqNumber ?? 'an RFQ'} has been closed.`,
      data,
      emailMode: 'immediate',
    });
  }

  // -------------------------------------------------------------------------
  // Account / organization lifecycle event helpers
  // -------------------------------------------------------------------------

  /** New org signed up → org admins (immediate welcome email). */
  async notifyAccountCreated(
    organizationId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId,
      type: NotificationType.ACCOUNT_CREATED,
      title: 'Welcome to the platform',
      message: `${data.orgName ?? 'Your organization'} is ready — complete verification to start sourcing.`,
      data,
      emailMode: 'immediate',
    });
  }

  /** Profile incomplete after 3h → org admins (one-time reminder email). */
  async notifyProfileReminder(
    organizationId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId,
      type: NotificationType.PROFILE_COMPLETED,
      title: 'Complete your organization profile',
      message: `Your organization profile is incomplete. Add your address, phone, and other details to unlock procurement features.`,
      data,
      emailMode: 'immediate',
    });
  }

  /** A user confirmed their email → that user only (in-app only). */
  async notifyEmailVerified(
    userId: string,
    organizationId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    const user = await this.userRepo.findEmailById(userId);
    await this.notifyUsers(user ? [{ id: user.id, email: user.email }] : [], {
      organizationId,
      type: NotificationType.EMAIL_VERIFIED,
      title: 'Email verified',
      message: 'Your email address has been verified.',
      data,
      emailMode: 'in_app_only',
    });
  }

  /** A member was invited → org admins (in-app only; invitee gets the invite email). */
  async notifyUserInvited(
    organizationId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId,
      type: NotificationType.USER_INVITED,
      title: 'Team member invited',
      message: `${data.email ?? 'A colleague'} has been invited to join ${data.orgName ?? 'your organization'}.`,
      data,
      emailMode: 'in_app_only',
    });
  }

  /** Organization approved or suspended by the platform → org admins (immediate). */
  async notifyOrgStatusChange(
    organizationId: string,
    type: NotificationType,
    data: NotificationEmailData,
  ): Promise<void> {
    if (type === NotificationType.ORG_APPROVED) {
      await this.notifyOrgAdmins({
        organizationId,
        type,
        title: 'Organization approved',
        message: `${data.orgName ?? 'Your organization'} has been approved.`,
        data,
        emailMode: 'immediate',
      });
      return;
    }
    if (type === NotificationType.ORG_SUSPENDED) {
      await this.notifyOrgAdmins({
        organizationId,
        type,
        title: 'Organization suspended',
        message: `${data.orgName ?? 'Your organization'} has been suspended.`,
        data,
        emailMode: 'immediate',
      });
      return;
    }
    this.logger.warn(
      `notifyOrgStatusChange called with unsupported type ${type}`,
    );
  }

  /** RFQ finalized with allocations → non-selected invited suppliers (immediate). */
  async notifyRfqFinalized(
    supplierOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId: supplierOrgId,
      type: NotificationType.REQUEST_FINALIZED,
      title: 'Procurement finalized',
      message: `Procurement for ${data.rfqNumber ?? 'an RFQ'} has been finalized — your quotation was not selected this time.`,
      data,
      emailMode: 'immediate',
    });
  }

  // -------------------------------------------------------------------------
  // Subscription / billing event helpers
  // -------------------------------------------------------------------------

  /** A subscription lifecycle transition → org admins (immediate). */
  async notifySubscriptionEvent(
    organizationId: string,
    type: NotificationType,
    data: NotificationEmailData,
  ): Promise<void> {
    const titles: Partial<Record<NotificationType, string>> = {
      [NotificationType.SUBSCRIPTION_ACTIVATED]: 'Subscription active',
      [NotificationType.SUBSCRIPTION_RENEWED]: 'Subscription renewed',
      [NotificationType.SUBSCRIPTION_PLAN_CHANGED]: 'Plan changed',
      [NotificationType.SUBSCRIPTION_PAUSED]: 'Subscription paused',
      [NotificationType.SUBSCRIPTION_RESUMED]: 'Subscription resumed',
      [NotificationType.SUBSCRIPTION_CANCELED]: 'Subscription canceled',
      [NotificationType.SUBSCRIPTION_EXPIRED]: 'Subscription expired',
      [NotificationType.SUBSCRIPTION_PAST_DUE]: 'Payment past due',
      [NotificationType.SUBSCRIPTION_RECOVERED]: 'Payment recovered',
      [NotificationType.SUBSCRIPTION_TRIAL_ENDED]: 'Trial ended',
    };
    const title = titles[type];
    if (!title) {
      this.logger.warn(
        `notifySubscriptionEvent called with unsupported type ${type}`,
      );
      return;
    }
    const plan = data.planName ? ` (${data.planName})` : '';
    await this.notifyOrgAdmins({
      organizationId,
      type,
      title,
      message: `${title}${plan}.`,
      data,
      emailMode: 'immediate',
    });
  }

  /** Subscription period ending soon → org admins (immediate, idempotent per sub). */
  async notifySubscriptionExpiring(
    organizationId: string,
    sub: SubscriptionLifecycleRow,
  ): Promise<void> {
    if (
      await this.notifRepo.existsExpiringSubscriptionNotice(
        sub.id,
        organizationId,
      )
    ) {
      return;
    }
    const [org, plan] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true },
      }),
      this.prisma.plan.findUnique({
        where: { id: sub.planId },
        select: { name: true },
      }),
    ]);
    await this.notifyOrgAdmins({
      organizationId,
      type: NotificationType.SUBSCRIPTION_EXPIRING,
      title: 'Subscription expiring soon',
      message: `Your subscription${plan?.name ? ` (${plan.name})` : ''} is expiring soon — keep your payment details up to date.`,
      data: {
        subscriptionId: sub.id,
        orgName: org?.name,
        planName: plan?.name,
        planAmount: sub.amount / 100,
        currency: sub.currency,
        periodEnd: sub.currentPeriodEnd,
      },
      emailMode: 'immediate',
    });
  }

  /**
   * Dispatch the notification matching a subscription history transition
   * (written by the webhook processor or a MANUAL admin action). Fetches the
   * org + plan names for the branded email.
   */
  async notifySubscriptionLifecycle(
    organizationId: string,
    historyType: SubscriptionHistoryEventType,
    sub: SubscriptionLifecycleRow,
  ): Promise<void> {
    const type = SUBSCRIPTION_HISTORY_TO_NOTIFICATION[historyType];
    if (!type) {
      this.logger.warn(
        `notifySubscriptionLifecycle called with unsupported history type ${historyType}`,
      );
      return;
    }
    const [org, plan] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true },
      }),
      this.prisma.plan.findUnique({
        where: { id: sub.planId },
        select: { name: true },
      }),
    ]);
    await this.notifySubscriptionEvent(organizationId, type, {
      subscriptionId: sub.id,
      orgName: org?.name,
      planName: plan?.name,
      planAmount: sub.amount / 100,
      currency: sub.currency,
      billingInterval:
        sub.billingIntervalCount > 1
          ? `${sub.billingIntervalCount} ${sub.billingInterval}s`
          : sub.billingInterval,
      periodEnd: sub.currentPeriodEnd,
      trialEnd: sub.trialEnd,
    });
  }

  // -------------------------------------------------------------------------
  // Catalog import event helpers
  // -------------------------------------------------------------------------

  /** Catalog OCR processing complete → pharmacy org admins (immediate). */
  async notifyCatalogProcessed(
    pharmacyOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId: pharmacyOrgId,
      type: NotificationType.CATALOG_PROCESSED,
      title: 'Catalog processed — review required',
      message: `Catalog "${data.rfqTitle ?? 'Unknown'}" processed with ${data.itemCount ?? 0} product(s). Review and confirm.`,
      data,
      emailMode: 'immediate',
    });
  }

  /** Catalog OCR processing failed → pharmacy org admins (immediate). */
  async notifyCatalogFailed(
    pharmacyOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId: pharmacyOrgId,
      type: NotificationType.CATALOG_FAILED,
      title: 'Catalog processing failed',
      message: `Catalog "${data.rfqTitle ?? 'Unknown'}" processing failed. ${data.rfqNumber ?? ''}`,
      data,
      emailMode: 'immediate',
    });
  }

  /** Catalog confirmed → pharmacy org admins (in-app only). */
  async notifyCatalogConfirmed(
    pharmacyOrgId: string,
    data: NotificationEmailData,
  ): Promise<void> {
    await this.notifyOrgAdmins({
      organizationId: pharmacyOrgId,
      type: NotificationType.CATALOG_CONFIRMED,
      title: 'Catalog confirmed',
      message: `Catalog "${data.rfqTitle ?? 'Unknown'}" has been confirmed and is ready for use.`,
      data,
      emailMode: 'in_app_only',
    });
  }

  // -------------------------------------------------------------------------
  // In-app reads (backing the notification controller)
  // -------------------------------------------------------------------------

  async listForUser(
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
    skip: number,
    take: number,
  ) {
    return this.notifRepo.findForUserPage(userId, filters, { skip, take });
  }

  async unreadCount(userId: string): Promise<number> {
    return this.notifRepo.countUnread(userId);
  }

  async markRead(id: string, userId: string): Promise<number> {
    const updated = await this.notifRepo.markRead(id, userId);
    if (updated > 0) {
      this.events$.next({ userId, kind: 'read', data: { id } });
    }
    return updated;
  }

  async markAllRead(userId: string): Promise<number> {
    const updated = await this.notifRepo.markAllRead(userId);
    if (updated > 0) {
      this.events$.next({ userId, kind: 'read-all', data: {} });
    }
    return updated;
  }

  // -------------------------------------------------------------------------
  // Email preferences
  // -------------------------------------------------------------------------

  /**
   * Every notification type with the user's current email preference. A type
   * without a stored row defaults to enabled.
   */
  async getEmailPreferences(
    userId: string,
  ): Promise<Array<{ type: NotificationType; enabled: boolean }>> {
    const rows = await this.notifRepo.findEmailPreferences(userId);
    const rowByType = new Map(rows.map((r) => [r.type, r.enabled]));
    return Object.values(NotificationType).map((type) => ({
      type,
      enabled: rowByType.get(type) ?? true,
    }));
  }

  /** Upsert a batch of the user's email preferences. */
  async updateEmailPreferences(
    userId: string,
    prefs: Array<{ type: NotificationType; enabled: boolean }>,
  ): Promise<void> {
    for (const pref of prefs) {
      await this.notifRepo.upsertEmailPreference(
        userId,
        pref.type,
        pref.enabled,
      );
    }
  }

  // -------------------------------------------------------------------------
  // SSE stream
  // -------------------------------------------------------------------------

  /**
   * Cold Observable of server-sent events for one user. Emits a `notification`
   * event whenever a row is created for the user, and `read`/`read-all` when
   * the user marks rows read (keeps other open tabs in sync). A 30s heartbeat
   * keeps proxies from closing idle connections.
   */
  streamForUser(userId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((observer) => {
      const subscription = this.events$
        .pipe(filter((event) => event.userId === userId))
        .subscribe({
          next: (event) => {
            observer.next({ type: event.kind, data: event.data });
          },
          error: (err) => observer.error(err),
        });

      const heartbeat = setInterval(() => {
        observer.next({ type: 'ping', data: new Date().toISOString() });
      }, 30000);

      return () => {
        subscription.unsubscribe();
        clearInterval(heartbeat);
      };
    });
  }

  // -------------------------------------------------------------------------
  // Scheduled work (invoked by NotificationSchedulerService)
  // -------------------------------------------------------------------------

  /**
   * Batch all un-emailed quotation-received/updated notifications into one
   * digest per recipient and mark them sent. Returns the number of digests
   * delivered. Failures are logged and retried on the next run.
   */
  async flushAggregatedEmails(): Promise<number> {
    const rows = await this.notifRepo.findPendingAggregatable();
    if (rows.length === 0) return 0;

    const byUser = new Map<
      string,
      { email: string; rows: PendingEmailRow[] }
    >();
    for (const row of rows) {
      const group = byUser.get(row.userId) ?? {
        email: row.user.email,
        rows: [],
      };
      group.rows.push(row);
      byUser.set(row.userId, group);
    }

    let delivered = 0;
    for (const group of byUser.values()) {
      const digestGroups = buildDigestGroups(group.rows);
      try {
        // At-least-once: send then flag. A failure after a successful send
        // re-batches the same rows into the next digest rather than losing them.
        await this.email.sendQuotationDigest(group.email, digestGroups);
        await this.notifRepo.markEmailSent(
          group.rows.map((r) => r.id),
          new Date(),
        );
        delivered++;
      } catch (err) {
        this.logger.error(
          `Quotation digest failed to ${group.email}: ${errMessage(err)}`,
        );
      }
    }
    return delivered;
  }

  /**
   * Emit a one-time "deadline approaching" notification to the still-open
   * invited suppliers of any SENT RFQ whose deadline is within `withinHours`.
   * Idempotent per (RFQ, supplier): a supplier already warned for an RFQ is
   * skipped, but suppliers not yet warned are still reminded even if a prior
   * run covered some of the RFQ's other suppliers before failing.
   */
  async scanExpiringRfqs(withinHours = 24): Promise<number> {
    const now = new Date();
    const before = new Date(now.getTime() + withinHours * 60 * 60 * 1000);
    const rfqs = await this.rfqRepo.findExpiringWithInvitations(now, before);

    let notified = 0;
    for (const rfq of rfqs) {
      const openSupplierOrgIds = rfq.invitations
        .filter(
          (i) => OPEN_INVITATION_STATUSES.includes(i.status) && i.supplierOrgId,
        )
        .map((i) => i.supplierOrgId);
      if (openSupplierOrgIds.length === 0) continue;

      const data: NotificationEmailData = {
        rfqId: rfq.id,
        rfqNumber: rfq.rfqNumber,
        rfqTitle: rfq.title,
        actorOrgName: rfq.organization.name,
        actorOrgId: (rfq.organization as { id?: string })?.id,
        actorOrgLogo:
          (rfq.organization as { logoUrl?: string | null })?.logoUrl ?? null,
        deadline: rfq.deadline?.toISOString() ?? null,
      };

      for (const supplierOrgId of openSupplierOrgIds) {
        if (
          await this.notifRepo.existsExpiringForRfqSupplier(
            rfq.id,
            supplierOrgId,
          )
        ) {
          continue;
        }
        await this.notifyOrgAdmins({
          organizationId: supplierOrgId,
          type: NotificationType.RFQ_EXPIRING,
          title: 'RFQ deadline approaching',
          message: `${rfq.rfqNumber} closes soon — submit your quotation.`,
          data,
          emailMode: 'immediate',
        });
        notified++;
      }
    }
    return notified;
  }

  /**
   * Scan for orgs registered 3+ hours ago whose profile is still incomplete
   * and that have not yet received a profile reminder. Sends a one-time
   * reminder email to each org's admins.
   */
  async scanIncompleteProfiles(): Promise<number> {
    const now = new Date();
    const minAge = new Date(now.getTime() - 27 * 60 * 60 * 1000); // 27h ago
    const maxAge = new Date(now.getTime() - 3 * 60 * 60 * 1000); // 3h ago

    const candidates = await this.prisma.organization.findMany({
      where: {
        status: 'ACTIVE',
        deletedAt: null,
        createdAt: { gte: minAge, lte: maxAge },
      },
      select: {
        id: true,
        name: true,
        type: true,
        email: true,
        phone: true,
        address: true,
        city: true,
        country: true,
        currency: true,
        discoveryScope: true,
      },
    });

    let notified = 0;
    for (const org of candidates) {
      // Skip already-complete profiles (same rules as the marketplace guard)
      const missing = getMissingProfileFields(org);
      const supplierScopeMissing =
        org.type === 'SUPPLIER' && !org.discoveryScope;
      if (missing.length === 0 && !supplierScopeMissing) continue;

      // Check if already reminded (PROFILE_COMPLETED notification exists)
      const alreadyReminded = await this.prisma.notification.findFirst({
        where: {
          organizationId: org.id,
          type: NotificationType.PROFILE_COMPLETED,
        },
      });
      if (alreadyReminded) continue;

      await this.notifyProfileReminder(org.id, {
        orgName: org.name,
      });
      notified++;
    }
    return notified;
  }
}

const OPEN_INVITATION_STATUSES: SupplierInvitationStatus[] = [
  SupplierInvitationStatus.INVITED,
  SupplierInvitationStatus.VIEWED,
  SupplierInvitationStatus.STARTED,
];

/**
 * The fields of an organization subscription needed to render a lifecycle
 * notification email (minor-unit amount is normalized to major units).
 */
export interface SubscriptionLifecycleRow {
  id: string;
  planId: string;
  amount: number;
  currency: string;
  billingInterval: string;
  billingIntervalCount: number;
  currentPeriodEnd: Date | null;
  trialEnd?: Date | null;
}

/** Subscription history transitions → notification types. */
const SUBSCRIPTION_HISTORY_TO_NOTIFICATION: Partial<
  Record<SubscriptionHistoryEventType, NotificationType>
> = {
  SUBSCRIBED: NotificationType.SUBSCRIPTION_ACTIVATED,
  TRIAL_STARTED: NotificationType.SUBSCRIPTION_ACTIVATED,
  TRIAL_ENDED: NotificationType.SUBSCRIPTION_TRIAL_ENDED,
  PLAN_CHANGED: NotificationType.SUBSCRIPTION_PLAN_CHANGED,
  RENEWED: NotificationType.SUBSCRIPTION_RENEWED,
  CANCELED: NotificationType.SUBSCRIPTION_CANCELED,
  PAUSED: NotificationType.SUBSCRIPTION_PAUSED,
  RESUMED: NotificationType.SUBSCRIPTION_RESUMED,
  PAST_DUE: NotificationType.SUBSCRIPTION_PAST_DUE,
  RECOVERED: NotificationType.SUBSCRIPTION_RECOVERED,
  EXPIRED: NotificationType.SUBSCRIPTION_EXPIRED,
};

/** Make domain data safe to persist in a Prisma Json column (dates → ISO). */
function toJson(data: NotificationEmailData): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue;
}

/** Roll pending rows into per-RFQ digest groups (rfqId → count). */
function buildDigestGroups(rows: PendingEmailRow[]): QuotationDigestGroup[] {
  const groups = new Map<string, QuotationDigestGroup>();
  for (const row of rows) {
    const data = (row.data ?? {}) as NotificationEmailData;
    const rfqId = data.rfqId ?? 'unknown';
    const existing = groups.get(rfqId);
    if (existing) {
      existing.count += 1;
    } else {
      groups.set(rfqId, {
        rfqId,
        rfqNumber: data.rfqNumber,
        rfqTitle: data.rfqTitle,
        rfqType: data.rfqType,
        count: 1,
      });
    }
  }
  return [...groups.values()];
}
