import type { Brand } from './brand';
import { renderEmail, type Fact } from './layout';

export { brandFromConfig, defaultBrand, type Brand } from './brand';
export { renderEmail, type EmailContent, type Fact } from './layout';

/** A fully-rendered email ready to hand to an {@link EmailProvider}. */
export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function link(brand: Brand, path: string): string {
  return `${brand.appUrl}${path}`;
}

function formatDate(value?: string | Date | null): string {
  if (!value) return '—';
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

// ---------------------------------------------------------------------------
// Account / auth lifecycle
// ---------------------------------------------------------------------------

export function verificationEmail(brand: Brand, url: string): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: `Welcome to ${brand.productName} — verify your email to activate your account.`,
    heading: `Welcome to ${brand.productName}`,
    paragraphs: [
      'To activate your account, verify your email address with the button below. You can then complete your organization verification to unlock marketplace access.',
    ],
    cta: { label: 'Verify email', url },
    footerNote:
      "If you didn't create this account, you can safely ignore this email.",
  });
  return { subject: 'Verify your email address', html, text };
}

export function passwordResetEmail(brand: Brand, url: string): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: 'Reset your password.',
    heading: 'Reset your password',
    paragraphs: [
      'We received a request to reset your password. Use the button below to choose a new one. This link expires shortly for your security.',
    ],
    cta: { label: 'Reset password', url },
    footerNote:
      "Didn't request this? Ignore this email and your password stays unchanged.",
  });
  return { subject: 'Reset your password', html, text };
}

export function invitationEmail(
  brand: Brand,
  orgName: string,
  url: string,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: `You've been invited to join ${orgName}.`,
    heading: `Join ${orgName}`,
    paragraphs: [
      `You've been invited to join <strong>${orgName}</strong> on ${brand.productName}. Accept the invitation to set up your account.`,
    ],
    cta: { label: 'Accept invitation', url },
    footerNote: 'This invitation will expire after a short period.',
  });
  return { subject: `You've been invited to join ${orgName}`, html, text };
}

/** Invitation for an external organization to join the platform. */
export function organizationInvitationEmail(
  brand: Brand,
  inviterOrgName: string,
  organizationType: string,
  url: string,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: `${inviterOrgName} invited your organization to join ${brand.productName}.`,
    heading: 'Your organization has been invited',
    paragraphs: [
      `<strong>${inviterOrgName}</strong> invited your organization to join <strong>${brand.productName}</strong> as a ${organizationType.toLowerCase()} organization.`,
      'Accept the invitation to create your organization and start working together on procurement.',
    ],
    cta: { label: 'Accept invitation', url },
    footerNote:
      'If you were not expecting this invitation, you can safely ignore this email. This invitation expires after a short period.',
  });
  return {
    subject: `${inviterOrgName} invited your organization to ${brand.productName}`,
    html,
    text,
  };
}

// ---------------------------------------------------------------------------
// External supplier portal invitation email
// ---------------------------------------------------------------------------

export function externalSupplierInvitationEmail(
  brand: Brand,
  data: NotificationEmailData,
  token: string,
): RenderedEmail {
  const portalUrl = `${brand.appUrl}/portal/${token}`;
  const facts: Fact[] = [];
  if (data.rfqNumber) facts.push({ label: 'RFQ', value: data.rfqNumber });
  if (data.rfqTitle) facts.push({ label: 'Title', value: data.rfqTitle });
  if (data.actorOrgName)
    facts.push({ label: 'From', value: data.actorOrgName });
  facts.push({ label: 'Respond by', value: formatDate(data.deadline) });

  const { html, text } = renderEmail(brand, {
    preheader: `New quotation request${data.rfqNumber ? ` ${data.rfqNumber}` : ''} — respond via secure portal.`,
    heading: 'New quotation request',
    paragraphs: [
      `${data.actorOrgName ?? 'A pharmacy'} has invited you to quote on a procurement request. Use the secure portal below to review the items and submit your quotation.`,
    ],
    facts,
    cta: {
      label: 'Open secure portal',
      url: portalUrl,
    },
    footerNote:
      'This link is unique and secure — do not share it. The portal will expire after the RFQ deadline.',
  });

  return {
    subject: `Quotation request${data.rfqNumber ? `: ${data.rfqNumber}` : ''} — secure portal access`,
    html,
    text,
  };
}

// ---------------------------------------------------------------------------
// Catalog import notification emails
// ---------------------------------------------------------------------------

export function catalogProcessedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const catalogName = data.rfqTitle ?? 'Unknown catalog';
  const supplierName = data.actorOrgName ?? 'Unknown supplier';
  const productCount = data.itemCount ?? 0;

  const facts: Fact[] = [
    { label: 'Catalog', value: catalogName },
    { label: 'Supplier', value: supplierName },
    { label: 'Products extracted', value: String(productCount) },
  ];

  const { html, text } = renderEmail(brand, {
    preheader: `Catalog "${catalogName}" processed — ${productCount} products extracted.`,
    heading: 'Catalog processed — review required',
    paragraphs: [
      `Your catalog <strong>${catalogName}</strong> from <strong>${supplierName}</strong> has been processed. ${productCount} product(s) were extracted and are ready for review.`,
      'Please review the extracted data, make any corrections, and confirm the catalog to make it available in procurement workflows.',
    ],
    facts,
    cta: {
      label: 'Review catalog',
      url: link(brand, '/app/catalog-imports'),
    },
  });

  return {
    subject: `Catalog processed: ${catalogName}`,
    html,
    text,
  };
}

export function catalogFailedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const catalogName = data.rfqTitle ?? 'Unknown catalog';
  const errorMsg = data.rfqNumber ?? 'An unknown error occurred';

  const { html, text } = renderEmail(brand, {
    preheader: `Catalog "${catalogName}" processing failed.`,
    heading: 'Catalog processing failed',
    paragraphs: [
      `Your catalog <strong>${catalogName}</strong> could not be processed.`,
      `Error: ${errorMsg}`,
      'Please check the file format and try importing again. If the problem persists, contact support.',
    ],
    cta: {
      label: 'View catalog',
      url: link(brand, '/app/catalog-imports'),
    },
  });

  return {
    subject: `Catalog failed: ${catalogName}`,
    html,
    text,
  };
}

// ---------------------------------------------------------------------------
// Phase 2.3 — procurement notification emails
// ---------------------------------------------------------------------------

/** Context carried on a notification and used to render its email. */
export interface NotificationEmailData {
  rfqId?: string;
  rfqNumber?: string;
  rfqTitle?: string;
  /** The quotation that triggered the event (quotation received/updated). */
  quotationId?: string;
  /** The organization that triggered the event (pharmacy or supplier). */
  actorOrgName?: string;
  actorOrgId?: string;
  actorOrgLogo?: string | null;
  /** The recipient organization's own name (used for lifecycle events). */
  orgName?: string;
  deadline?: string | Date | null;
  awardedQuantity?: number;
  itemCount?: number;
  /** Procurement was force-closed with deliveries still outstanding. */
  forced?: boolean;
  /** Human-readable reason, e.g. verification action required / suspension. */
  reason?: string | null;
  /** Email address a lifecycle event concerns (e.g. a member invite). */
  email?: string;
  /** Absolute link to verify the account — rendered by the welcome email. */
  verificationUrl?: string;
  /** RFQ type — 'STANDARD' | 'URGENT'. Used to style notifications/emails. */
  rfqType?: string;
  // Subscription / billing context
  subscriptionId?: string;
  planName?: string;
  planAmount?: number;
  currency?: string;
  billingInterval?: string;
  periodEnd?: string | Date | null;
  trialEnd?: string | Date | null;
}

function rfqFacts(data: NotificationEmailData): Fact[] {
  const facts: Fact[] = [];
  if (data.rfqNumber) facts.push({ label: 'RFQ', value: data.rfqNumber });
  if (data.rfqTitle) facts.push({ label: 'Title', value: data.rfqTitle });
  return facts;
}

export function rfqInvitationEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const isUrgent = data.rfqType === 'URGENT';
  const facts = rfqFacts(data);
  if (data.actorOrgName)
    facts.push({ label: 'From', value: data.actorOrgName });
  if (!isUrgent) {
    facts.push({ label: 'Respond by', value: formatDate(data.deadline) });
  }

  const { html, text } = renderEmail(brand, {
    preheader: isUrgent
      ? `URGENT — immediate quotation required${data.rfqNumber ? ` for ${data.rfqNumber}` : ''}.`
      : `New request for quotation${data.rfqNumber ? ` ${data.rfqNumber}` : ''}.`,
    heading: isUrgent
      ? 'Urgent: Immediate quotation required'
      : 'New request for quotation',
    paragraphs: isUrgent
      ? [
          `${data.actorOrgName ?? 'A pharmacy'} has placed an urgent order requiring immediate attention. This is a time-sensitive request — please review the items and submit your quotation as soon as possible.`,
        ]
      : [
          `${data.actorOrgName ?? 'A pharmacy'} has invited your organization to quote on a request. Review the items and submit your quotation before the deadline.`,
        ],
    facts,
    cta: {
      label: isUrgent ? 'Respond now' : 'View request',
      url: link(
        brand,
        data.rfqId ? `/app/procurement/${data.rfqId}` : '/app/procurement',
      ),
    },
  });
  return {
    subject: isUrgent
      ? `URGENT: Immediate quotation required${data.rfqNumber ? ` — ${data.rfqNumber}` : ''}`
      : `New RFQ invitation${data.rfqNumber ? `: ${data.rfqNumber}` : ''}`,
    html,
    text,
  };
}

export function supplierDeclinedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const facts = rfqFacts(data);
  if (data.actorOrgName)
    facts.push({ label: 'Supplier', value: data.actorOrgName });

  const { html, text } = renderEmail(brand, {
    preheader: `${data.actorOrgName ?? 'A supplier'} declined to participate.`,
    heading: 'A supplier declined your RFQ',
    paragraphs: [
      `${data.actorOrgName ?? 'A supplier'} has declined to participate in your request for quotation. You can still review responses from the remaining invited suppliers.`,
    ],
    facts,
    cta: {
      label: 'View RFQ',
      url: link(
        brand,
        data.rfqId ? `/app/procurement/${data.rfqId}` : '/app/procurement',
      ),
    },
  });
  return {
    subject: `Supplier declined${data.rfqNumber ? `: ${data.rfqNumber}` : ''}`,
    html,
    text,
  };
}

export function supplierAwardedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const facts = rfqFacts(data);
  if (data.actorOrgName)
    facts.push({ label: 'Awarded by', value: data.actorOrgName });

  const { html, text } = renderEmail(brand, {
    preheader: `Congratulations — you've been awarded an RFQ.`,
    heading: "You've been awarded 🎉",
    paragraphs: [
      `${data.actorOrgName ?? 'A pharmacy'} has awarded your organization one or more items on this request. Review the awarded quantities and prepare for fulfilment.`,
    ],
    facts,
    cta: { label: 'View awards', url: link(brand, '/app/purchase-orders') },
  });
  return {
    subject: `You've been awarded${data.rfqNumber ? `: ${data.rfqNumber}` : ''}`,
    html,
    text,
  };
}

export function procurementClosedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const facts = rfqFacts(data);
  if (data.actorOrgName)
    facts.push({ label: 'Pharmacy', value: data.actorOrgName });

  const { html, text } = renderEmail(brand, {
    preheader: `Procurement closed${data.rfqNumber ? ` for ${data.rfqNumber}` : ''}.`,
    heading: 'Procurement closed',
    paragraphs: [
      data.forced
        ? `The pharmacy has closed the procurement for this request while some deliveries were still outstanding. No further deliveries are expected — please review your awards history and contact the pharmacy with any questions.`
        : `The procurement for this request has been completed and closed. Thank you for your participation — a record of this award is available in your awards history.`,
    ],
    facts,
    cta: { label: 'View awards', url: link(brand, '/app/purchase-orders') },
  });
  return {
    subject: `Procurement closed${data.rfqNumber ? `: ${data.rfqNumber}` : ''}`,
    html,
    text,
  };
}

export function rfqExpiringEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const facts = rfqFacts(data);
  if (data.actorOrgName)
    facts.push({ label: 'From', value: data.actorOrgName });
  facts.push({ label: 'Respond by', value: formatDate(data.deadline) });

  const { html, text } = renderEmail(brand, {
    preheader: `Deadline approaching${data.rfqNumber ? ` for ${data.rfqNumber}` : ''}.`,
    heading: 'RFQ deadline approaching',
    paragraphs: [
      `The deadline for this request for quotation is approaching. Submit or update your quotation before it closes to be considered.`,
    ],
    facts,
    cta: {
      label: 'Submit quotation',
      url: link(
        brand,
        data.rfqId ? `/app/procurement/${data.rfqId}` : '/app/procurement',
      ),
    },
  });
  return {
    subject: `RFQ deadline approaching${data.rfqNumber ? `: ${data.rfqNumber}` : ''}`,
    html,
    text,
  };
}

// ---------------------------------------------------------------------------
// Aggregated quotation digest (Phase 2.3 email aggregation rule)
// ---------------------------------------------------------------------------

/** One RFQ's worth of newly received/updated quotations in a digest. */
export interface QuotationDigestGroup {
  rfqId: string;
  rfqNumber?: string;
  rfqTitle?: string;
  rfqType?: string;
  count: number;
}

export function quotationDigestEmail(
  brand: Brand,
  groups: QuotationDigestGroup[],
): RenderedEmail {
  const total = groups.reduce((sum, g) => sum + g.count, 0);
  const isUrgent = groups.some((g) => g.rfqType === 'URGENT');
  const facts: Fact[] = groups.map((g) => ({
    label: g.rfqNumber ?? g.rfqTitle ?? g.rfqId,
    value: `${g.count} new ${g.count === 1 ? 'quotation' : 'quotations'}`,
  }));

  const single = groups.length === 1 ? groups[0] : undefined;

  const { html, text } = renderEmail(brand, {
    preheader: isUrgent
      ? `Urgent — ${total} new ${total === 1 ? 'quotation' : 'quotations'} received.`
      : `${total} new ${total === 1 ? 'quotation' : 'quotations'} received.`,
    heading: isUrgent
      ? single
        ? 'URGENT: New quotation received'
        : `URGENT: ${total} new quotations received`
      : total === 1
        ? 'New quotation received'
        : `${total} new quotations received`,
    paragraphs: isUrgent
      ? single
        ? [
            `A supplier has responded to your urgent order ${single.rfqNumber ?? ''}. Review and compare immediately — urgent orders require fast action.`,
          ]
        : [
            `Suppliers have responded to your urgent order(s) across ${groups.length} request(s). Review and compare offers immediately.`,
          ]
      : single
        ? [
            `You have ${single.count} new ${single.count === 1 ? 'quotation' : 'quotations'} on ${single.rfqNumber ?? 'your request'}. Open the comparison workspace to review pricing, availability and lead times.`,
          ]
        : [
            `Suppliers have submitted new quotations across ${groups.length} of your requests. Open each to compare offers side by side.`,
          ],
    facts,
    cta: {
      label: single ? 'Compare quotations' : 'View requests',
      url: link(
        brand,
        single ? `/app/procurement/${single.rfqId}` : '/app/procurement',
      ),
    },
  });
  return {
    subject: isUrgent
      ? single
        ? `URGENT: New quotation — ${single.rfqNumber ?? single.rfqTitle ?? single.rfqId}`
        : `URGENT: ${total} new quotation${total === 1 ? '' : 's'} received`
      : total === 1
        ? `New quotation received${single?.rfqNumber ? `: ${single.rfqNumber}` : ''}`
        : `${total} new quotations received`,
    html,
    text,
  };
}

// ---------------------------------------------------------------------------
// Account / organization lifecycle emails
// ---------------------------------------------------------------------------

/** Post-signup welcome, sent to the new organization admin(s). When email
 * verification is required the same email carries the verify link so the user
 * gets a single message instead of two. */
export function welcomeEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const needsVerification = !!data.verificationUrl;
  const { html, text } = renderEmail(brand, {
    preheader: needsVerification
      ? `Welcome to ${brand.productName} — verify your email to activate your account.`
      : `Welcome to ${brand.productName}.`,
    heading: `Welcome to ${brand.productName}`,
    paragraphs: [
      needsVerification
        ? 'To activate your account, verify your email address with the button below. You can then complete your organization verification to unlock marketplace access.'
        : 'To get started, confirm your email address and complete your organization verification to unlock marketplace access.',
    ],
    cta: needsVerification
      ? { label: 'Verify email', url: data.verificationUrl! }
      : { label: 'Go to dashboard', url: link(brand, '/app/dashboard') },
    footerNote:
      'If you have any questions, reply to this email and our team will help you get set up.',
  });
  return { subject: `Welcome to ${brand.productName}`, html, text };
}

/** Organization approved by the platform → admin(s) (immediate). */
export function orgApprovedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const orgName = data.orgName ?? 'your organization';
  const { html, text } = renderEmail(brand, {
    preheader: `${orgName} has been approved.`,
    heading: 'Your organization has been approved',
    paragraphs: [
      `Great news — <strong>${orgName}</strong> has been approved on ${brand.productName}. You now have full access to procurement workflows.`,
    ],
    cta: { label: 'Go to dashboard', url: link(brand, '/app/dashboard') },
  });
  return { subject: `${orgName} has been approved`, html, text };
}

/** Organization suspended by the platform → admin(s) (immediate). */
export function orgSuspendedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const orgName = data.orgName ?? 'your organization';
  const facts: Fact[] = [];
  if (data.reason) facts.push({ label: 'Reason', value: data.reason });

  const { html, text } = renderEmail(brand, {
    preheader: `${orgName} has been suspended.`,
    heading: 'Your organization has been suspended',
    paragraphs: [
      `<strong>${orgName}</strong> has been suspended on ${brand.productName}. Your access to procurement workflows is temporarily restricted.`,
    ],
    facts,
    cta: { label: 'Contact support', url: `mailto:${brand.supportEmail}` },
    footerNote:
      'If you believe this is a mistake, contact our support team and we will investigate promptly.',
  });
  return { subject: `${orgName} has been suspended`, html, text };
}

// ---------------------------------------------------------------------------
// RFQ finalization (not-selected suppliers) emails
// ---------------------------------------------------------------------------

/** RFQ finalized with allocations → non-selected invited supplier admins. */
export function rfqFinalizedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const facts = rfqFacts(data);
  if (data.actorOrgName)
    facts.push({ label: 'Pharmacy', value: data.actorOrgName });

  const { html, text } = renderEmail(brand, {
    preheader: `Procurement finalized${data.rfqNumber ? ` for ${data.rfqNumber}` : ''}.`,
    heading: 'Procurement finalized',
    paragraphs: [
      `The pharmacy has finalized procurement for this request and your quotation was not selected this time. We encourage you to keep quoting on future requests — strong responses are always welcome.`,
    ],
    facts,
    cta: {
      label: 'Browse new requests',
      url: link(brand, '/app/procurement'),
    },
  });
  return {
    subject: `Procurement finalized${data.rfqNumber ? `: ${data.rfqNumber}` : ''}`,
    html,
    text,
  };
}

// ---------------------------------------------------------------------------
// Organization verification emails
// ---------------------------------------------------------------------------

function verificationFacts(data: NotificationEmailData): Fact[] {
  const facts: Fact[] = [];
  if (data.reason) facts.push({ label: 'Details', value: data.reason });
  if (data.deadline)
    facts.push({ label: 'Deadline', value: formatDate(data.deadline) });
  return facts;
}

/** Verification submitted → org admins. */
export function verificationSubmittedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: 'Your verification documents are being reviewed.',
    heading: 'Verification submitted',
    paragraphs: [
      'Your organization verification has been submitted and is now under review by our compliance team. You will be notified once a decision is made.',
    ],
    facts: verificationFacts(data),
    cta: {
      label: 'View verification',
      url: link(brand, '/app/organization'),
    },
  });
  return { subject: 'Verification submitted', html, text };
}

/** Action required on a verification → org admins. */
export function verificationActionRequiredEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: 'Your verification needs attention.',
    heading: 'Verification action required',
    paragraphs: [
      'Our team reviewed your verification and needs more information before it can be approved.',
    ],
    facts: verificationFacts(data),
    cta: {
      label: 'Resolve now',
      url: link(brand, '/app/organization'),
    },
    footerNote:
      'Please respond before the deadline to keep marketplace access.',
  });
  return { subject: 'Verification action required', html, text };
}

/** Organization verified → org admins. */
export function organizationVerifiedEmail(
  brand: Brand,
  _data: NotificationEmailData,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: 'Your organization has been verified.',
    heading: 'Organization verified',
    paragraphs: [
      'Congratulations — your organization has been fully verified. You now have full marketplace access and can participate in procurement workflows.',
    ],
    cta: { label: 'Go to dashboard', url: link(brand, '/app/dashboard') },
  });
  return { subject: 'Organization verified', html, text };
}

/** Organization suspended for verification reasons → org admins. */
export function organizationSuspendedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: 'Your organization access is restricted.',
    heading: 'Organization suspended',
    paragraphs: [
      'Your organization has been suspended because of an unresolved verification requirement. Marketplace access is restricted until the issue is resolved.',
    ],
    facts: verificationFacts(data),
    cta: {
      label: 'Review verification',
      url: link(brand, '/app/organization'),
    },
  });
  return { subject: 'Organization suspended', html, text };
}

/** Verification deadline approaching → org admins. */
export function verificationDeadlineApproachingEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: 'Your verification deadline is approaching.',
    heading: 'Verification deadline approaching',
    paragraphs: [
      'Complete your organization verification before the deadline to keep marketplace access.',
    ],
    facts: verificationFacts(data),
    cta: {
      label: 'Complete verification',
      url: link(brand, '/app/organization'),
    },
  });
  return { subject: 'Verification deadline approaching', html, text };
}

/** Verification deadline expired → org admins. */
export function verificationDeadlineExpiredEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: 'Your verification deadline has passed.',
    heading: 'Verification deadline expired',
    paragraphs: [
      'Your verification deadline has passed and marketplace access is now restricted. Complete your verification to restore access.',
    ],
    facts: verificationFacts(data),
    cta: {
      label: 'Complete verification',
      url: link(brand, '/app/organization'),
    },
  });
  return { subject: 'Verification deadline expired', html, text };
}

// ---------------------------------------------------------------------------
// Subscription / billing emails
// ---------------------------------------------------------------------------

function formatMoney(value?: number, currency?: string): string {
  if (value === undefined || value === null) return '—';
  const code = (currency ?? 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
    }).format(value);
  } catch {
    return `${value} ${code}`;
  }
}

function subscriptionFacts(data: NotificationEmailData): Fact[] {
  const facts: Fact[] = [];
  if (data.planName) facts.push({ label: 'Plan', value: data.planName });
  const amount = formatMoney(data.planAmount, data.currency);
  if (amount !== '—') facts.push({ label: 'Amount', value: amount });
  if (data.billingInterval)
    facts.push({ label: 'Billing period', value: data.billingInterval });
  if (data.periodEnd)
    facts.push({ label: 'Period end', value: formatDate(data.periodEnd) });
  return facts;
}

interface SubscriptionEmailOpts {
  preheader: string;
  heading: string;
  paragraphs: string[];
  subject: string;
  /** Path within the app the CTA should link to. */
  ctaPath?: string;
  ctaLabel?: string;
}

/** Shared renderer for all subscription lifecycle emails. */
function renderSubscriptionEmail(
  brand: Brand,
  data: NotificationEmailData,
  opts: SubscriptionEmailOpts,
): RenderedEmail {
  const { html, text } = renderEmail(brand, {
    preheader: opts.preheader,
    heading: opts.heading,
    paragraphs: opts.paragraphs,
    facts: subscriptionFacts(data),
    cta: opts.ctaPath
      ? {
          label: opts.ctaLabel ?? 'Manage subscription',
          url: link(brand, opts.ctaPath),
        }
      : undefined,
  });
  return { subject: opts.subject, html, text };
}

export function subscriptionActivatedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your subscription is active.',
    heading: 'Your subscription is active',
    paragraphs: [
      'Your subscription has been activated. You now have access to the features included in your plan.',
    ],
    subject: `Subscription active${data.planName ? `: ${data.planName}` : ''}`,
    ctaPath: '/app/billing',
  });
}

export function subscriptionRenewedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your subscription has been renewed.',
    heading: 'Your subscription has been renewed',
    paragraphs: [
      'Your subscription has been renewed for another billing period. Thank you for staying with us.',
    ],
    subject: `Subscription renewed${data.planName ? `: ${data.planName}` : ''}`,
    ctaPath: '/app/billing',
  });
}

export function subscriptionPlanChangedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your plan has been changed.',
    heading: 'Your plan has been changed',
    paragraphs: [
      `Your subscription plan has been changed${data.planName ? ` to <strong>${data.planName}</strong>` : ''}. Review your updated plan and billing details below.`,
    ],
    subject: `Plan changed${data.planName ? `: ${data.planName}` : ''}`,
    ctaPath: '/app/billing',
  });
}

export function subscriptionPausedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your subscription has been paused.',
    heading: 'Your subscription has been paused',
    paragraphs: [
      'Your subscription has been paused. Billing is on hold and access to paid features may be limited until you resume it.',
    ],
    subject: 'Subscription paused',
    ctaPath: '/app/billing',
    ctaLabel: 'Manage subscription',
  });
}

export function subscriptionResumedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your subscription has been resumed.',
    heading: 'Your subscription has been resumed',
    paragraphs: [
      'Your subscription has been resumed and you are back in good standing. Billing will continue normally.',
    ],
    subject: 'Subscription resumed',
    ctaPath: '/app/billing',
  });
}

export function subscriptionCanceledEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your subscription has been canceled.',
    heading: 'Your subscription has been canceled',
    paragraphs: [
      'Your subscription has been canceled. Paid features will remain available until the end of the current billing period.',
    ],
    subject: 'Subscription canceled',
    ctaPath: '/app/billing',
  });
}

export function subscriptionExpiringEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your subscription expires soon.',
    heading: 'Your subscription is expiring soon',
    paragraphs: [
      'Your current subscription period is coming to an end. Make sure your payment details are up to date so you are not interrupted.',
    ],
    subject: `Subscription expiring soon${data.planName ? `: ${data.planName}` : ''}`,
    ctaPath: '/app/billing',
    ctaLabel: 'Update billing',
  });
}

export function subscriptionExpiredEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your subscription has expired.',
    heading: 'Your subscription has expired',
    paragraphs: [
      'Your subscription period has ended and paid features are no longer available. Renew to restore access.',
    ],
    subject: 'Subscription expired',
    ctaPath: '/app/billing',
    ctaLabel: 'Renew subscription',
  });
}

export function subscriptionPastDueEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'A payment on your subscription is past due.',
    heading: 'Payment past due',
    paragraphs: [
      'We were unable to process a payment for your subscription. Update your payment method to avoid a disruption in service.',
    ],
    subject: 'Payment past due',
    ctaPath: '/app/billing',
    ctaLabel: 'Update payment method',
  });
}

export function subscriptionRecoveredEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your subscription payment has been recovered.',
    heading: 'Payment recovered',
    paragraphs: [
      'Your subscription payment has been successfully processed. Your account is back in good standing.',
    ],
    subject: 'Payment recovered',
    ctaPath: '/app/billing',
  });
}

export function subscriptionTrialEndedEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  return renderSubscriptionEmail(brand, data, {
    preheader: 'Your trial has ended.',
    heading: 'Your trial has ended',
    paragraphs: [
      'Your free trial period has ended. Choose a plan to continue using the platform without interruption.',
    ],
    subject: 'Trial ended',
    ctaPath: '/app/billing',
    ctaLabel: 'Choose a plan',
  });
}

// ---------------------------------------------------------------------------
// Profile completion
// ---------------------------------------------------------------------------

export function profileReminderEmail(
  brand: Brand,
  data: NotificationEmailData,
): RenderedEmail {
  const orgName = data.orgName ?? 'your organization';
  const { html, text } = renderEmail(brand, {
    preheader: `Complete your ${orgName} profile to get started.`,
    heading: 'Complete your organization profile',
    paragraphs: [
      `Your organization <strong>${orgName}</strong> has been created, but your profile is not yet complete.`,
      'To access procurement features like RFQs, quotations, and supplier discovery, you need to add your address, phone number, and other basic information.',
    ],
    cta: {
      label: 'Complete your profile',
      url: link(brand, '/app/organization'),
    },
    footerNote:
      'This is a one-time reminder. You can complete your profile at any time from your organization settings.',
  });
  return { subject: `Complete your ${orgName} profile`, html, text };
}
