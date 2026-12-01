import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationType } from '@db';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import type { EmailProvider } from './providers/email-provider.interface';
import {
  brandFromConfig,
  catalogFailedEmail,
  catalogProcessedEmail,
  externalSupplierInvitationEmail,
  invitationEmail,
  organizationInvitationEmail,
  orgApprovedEmail,
  organizationSuspendedEmail,
  organizationVerifiedEmail,
  orgSuspendedEmail,
  passwordResetEmail,
  procurementClosedEmail,
  profileReminderEmail,
  quotationDigestEmail,
  rfqExpiringEmail,
  rfqFinalizedEmail,
  rfqInvitationEmail,
  subscriptionActivatedEmail,
  subscriptionCanceledEmail,
  subscriptionExpiredEmail,
  subscriptionExpiringEmail,
  subscriptionPastDueEmail,
  subscriptionPausedEmail,
  subscriptionPlanChangedEmail,
  subscriptionRecoveredEmail,
  subscriptionRenewedEmail,
  subscriptionResumedEmail,
  subscriptionTrialEndedEmail,
  supplierAwardedEmail,
  supplierDeclinedEmail,
  verificationActionRequiredEmail,
  verificationDeadlineApproachingEmail,
  verificationDeadlineExpiredEmail,
  verificationEmail,
  verificationSubmittedEmail,
  welcomeEmail,
  type Brand,
  type NotificationEmailData,
  type QuotationDigestGroup,
  type RenderedEmail,
} from './templates';

@Injectable()
export class EmailService {
  private readonly brand: Brand;

  constructor(
    @Inject('EMAIL_PROVIDER') private readonly provider: EmailProvider,
    private readonly config: ConfigService,
    private readonly settingsCache: SettingsCacheService,
  ) {
    this.brand = brandFromConfig(config);
  }

  private async buildLink(path: string): Promise<string> {
    const settings = await this.settingsCache.getSettings();
    const baseUrl = settings.platformUrl || this.config.get<string>('APP_URL');

    if (!baseUrl) {
      if (this.config.get<string>('NODE_ENV') === 'production') {
        throw new Error(
          'Platform URL is not configured. Please set it in platform settings or APP_URL environment variable.',
        );
      }
      return `http://localhost:3000${path}`;
    }
    return `${baseUrl}${path}`;
  }

  private async resolveFrom(): Promise<string> {
    const settings = await this.settingsCache.getSettings();
    const address =
      settings.mailFromAddress ||
      this.config.get<string>('EMAIL_FROM_ADDRESS') ||
      'noreply@pharma-platform.com';
    const name =
      settings.mailFromName ||
      this.config.get<string>('EMAIL_FROM_NAME') ||
      undefined;
    return name ? `"${name}" <${address}>` : address;
  }

  private async resolveReplyTo(): Promise<string | undefined> {
    const settings = await this.settingsCache.getSettings();
    const address =
      settings.mailReplyToAddress ||
      this.config.get<string>('EMAIL_REPLY_TO_ADDRESS') ||
      settings.supportEmail ||
      this.config.get<string>('EMAIL_SUPPORT') ||
      undefined;
    const name =
      settings.mailReplyToName ||
      this.config.get<string>('EMAIL_REPLY_TO_NAME') ||
      undefined;
    if (!address) return undefined;
    return name ? `"${name}" <${address}>` : address;
  }

  private async resolveHeaders(): Promise<Record<string, string>> {
    const settings = await this.settingsCache.getSettings();
    const baseUrl =
      settings.platformUrl || this.config.get<string>('APP_URL') || '';

    // Product-grade defaults — improve deliverability & compliance (Gmail 2024+)
    const defaults: Record<string, string> = {
      'X-Mailer': 'PharmaProc Mailer',
      'X-Auto-Response-Suppress': 'OOF, AutoReply',
      'Auto-Submitted': 'auto-generated',
      Precedence: 'bulk',
      'MIME-Version': '1.0',
    };

    // One-click unsubscribe (required for bulk, harmless for transactional)
    if (baseUrl) {
      const domain = (() => {
        try {
          return new URL(baseUrl).hostname;
        } catch {
          return baseUrl;
        }
      })();
      const support =
        settings.supportEmail ||
        this.config.get<string>('EMAIL_SUPPORT') ||
        'support@pharmaproc.com';
      defaults['List-Unsubscribe'] =
        `<mailto:${support}?subject=unsubscribe>, <${baseUrl}/unsubscribe>`;
      defaults['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
      defaults['Feedback-ID'] = `${domain}:transactional`;
    }

    // Env-level overrides (JSON string or per-header vars)
    const envHeadersRaw = this.config.get<string>('EMAIL_HEADERS');
    let envHeaders: Record<string, string> = {};
    if (envHeadersRaw) {
      try {
        const parsed: unknown = JSON.parse(envHeadersRaw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          envHeaders = parsed as Record<string, string>;
        }
      } catch {
        // ignore malformed JSON — admin headers take precedence
      }
    }

    // Admin custom headers (stored as JSON object) — highest precedence
    const adminHeaders = settings.mailHeaders ?? {};

    return { ...defaults, ...envHeaders, ...adminHeaders };
  }

  /**
   * Send a pre-rendered email (subject + html + text). Used by the
   * notification layer, which builds its own branded templates.
   */
  async sendRendered(to: string, email: RenderedEmail): Promise<void> {
    const from = await this.resolveFrom();
    const replyTo = await this.resolveReplyTo();
    const headers = await this.resolveHeaders();
    await this.provider.send({
      from,
      to,
      subject: email.subject,
      html: email.html,
      text: email.text,
      replyTo,
      headers,
      tags: [{ name: 'category', value: 'transactional' }],
    });
  }

  /** Absolutize the frontend verification URL for a raw verification token. */
  async buildVerificationLink(token: string): Promise<string> {
    return this.buildLink(`/verify-email?token=${token}`);
  }

  async sendVerificationEmail(email: string, token: string): Promise<void> {
    const link = await this.buildVerificationLink(token);
    await this.sendRendered(email, verificationEmail(this.brand, link));
  }

  async sendPasswordResetEmail(email: string, token: string): Promise<void> {
    const link = await this.buildLink(`/reset-password?token=${token}`);
    await this.sendRendered(email, passwordResetEmail(this.brand, link));
  }

  async sendInvitationEmail(
    email: string,
    orgName: string,
    token: string,
  ): Promise<void> {
    const link = await this.buildLink(`/accept-invite?token=${token}`);
    await this.sendRendered(email, invitationEmail(this.brand, orgName, link));
  }

  async sendOrganizationInvitationEmail(
    email: string,
    inviterOrgName: string,
    organizationType: string,
    token: string,
  ): Promise<void> {
    const link = await this.buildLink(`/register?token=${token}`);
    await this.sendRendered(
      email,
      organizationInvitationEmail(
        this.brand,
        inviterOrgName,
        organizationType,
        link,
      ),
    );
  }

  /** Send external supplier invitation with portal token. */
  async sendExternalSupplierInvitationEmail(
    email: string,
    data: NotificationEmailData,
    token: string,
  ): Promise<void> {
    await this.sendRendered(
      email,
      externalSupplierInvitationEmail(this.brand, data, token),
    );
  }

  // -------------------------------------------------------------------------
  // Phase 2.3 — procurement notification emails
  // -------------------------------------------------------------------------

  /**
   * Render and send the branded email for an immediate notification event.
   * Aggregated types (quotation received/updated) are not handled here — they
   * are batched into a digest via {@link sendQuotationDigest}.
   */
  async sendNotificationEmail(
    to: string,
    type: NotificationType,
    data: NotificationEmailData,
  ): Promise<void> {
    const rendered = this.renderNotification(type, data);
    if (rendered) await this.sendRendered(to, rendered);
  }

  /** Send one aggregated digest of newly received/updated quotations. */
  async sendQuotationDigest(
    to: string,
    groups: QuotationDigestGroup[],
  ): Promise<void> {
    await this.sendRendered(to, quotationDigestEmail(this.brand, groups));
  }

  private renderNotification(
    type: NotificationType,
    data: NotificationEmailData,
  ): RenderedEmail | null {
    switch (type) {
      case NotificationType.REQUEST_SENT:
        return rfqInvitationEmail(this.brand, data);
      case NotificationType.SUPPLIER_DECLINED:
        return supplierDeclinedEmail(this.brand, data);
      case NotificationType.SUPPLIER_AWARDED:
        return supplierAwardedEmail(this.brand, data);
      case NotificationType.PROCUREMENT_CLOSED:
        return procurementClosedEmail(this.brand, data);
      case NotificationType.RFQ_EXPIRING:
        return rfqExpiringEmail(this.brand, data);
      case NotificationType.CATALOG_PROCESSED:
        return catalogProcessedEmail(this.brand, data);
      case NotificationType.CATALOG_FAILED:
        return catalogFailedEmail(this.brand, data);
      case NotificationType.CATALOG_CONFIRMED:
        return null; // in-app only
      case NotificationType.ACCOUNT_CREATED:
        return welcomeEmail(this.brand, data);
      case NotificationType.ORG_APPROVED:
        return orgApprovedEmail(this.brand, data);
      case NotificationType.ORG_SUSPENDED:
        return orgSuspendedEmail(this.brand, data);
      case NotificationType.REQUEST_FINALIZED:
        return rfqFinalizedEmail(this.brand, data);
      case NotificationType.VERIFICATION_SUBMITTED:
        return verificationSubmittedEmail(this.brand, data);
      case NotificationType.VERIFICATION_ACTION_REQUIRED:
        return verificationActionRequiredEmail(this.brand, data);
      case NotificationType.ORGANIZATION_VERIFIED:
        return organizationVerifiedEmail(this.brand, data);
      case NotificationType.ORGANIZATION_SUSPENDED:
        return organizationSuspendedEmail(this.brand, data);
      case NotificationType.VERIFICATION_DEADLINE_APPROACHING:
        return verificationDeadlineApproachingEmail(this.brand, data);
      case NotificationType.VERIFICATION_DEADLINE_EXPIRED:
        return verificationDeadlineExpiredEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_ACTIVATED:
        return subscriptionActivatedEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_RENEWED:
        return subscriptionRenewedEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_PLAN_CHANGED:
        return subscriptionPlanChangedEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_PAUSED:
        return subscriptionPausedEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_RESUMED:
        return subscriptionResumedEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_CANCELED:
        return subscriptionCanceledEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_EXPIRING:
        return subscriptionExpiringEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_EXPIRED:
        return subscriptionExpiredEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_PAST_DUE:
        return subscriptionPastDueEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_RECOVERED:
        return subscriptionRecoveredEmail(this.brand, data);
      case NotificationType.SUBSCRIPTION_TRIAL_ENDED:
        return subscriptionTrialEndedEmail(this.brand, data);
      case NotificationType.PROFILE_COMPLETED:
        return profileReminderEmail(this.brand, data);
      default:
        return null;
    }
  }
}
