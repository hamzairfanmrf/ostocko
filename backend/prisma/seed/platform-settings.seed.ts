import type { PrismaClient } from '@db';

const DEFAULT_PRIVACY_POLICY = `# Privacy Policy

**Effective date:** 5 September 2026
**Last updated:** 5 September 2026
**Controller:** PharmaProc (operated by Xupyter Solutions) — support@pharmaproc.com

> This policy explains how PharmaProc collects, uses, and protects your information when you use the PharmaProc pharmaceutical procurement platform. The platform connects **Pharmacies / Buyers** and **Suppliers / Distributors** for the full RFQ lifecycle: RFQ creation, supplier invitation, quotation, comparison/optimization, award allocation, and purchase-order fulfillment.

## 1. Who we are and scope

PharmaProc is a multi-tenant B2B marketplace. This policy applies to app.pharmaproc.com, api.pharmaproc.com and related services. It does not cover data you exchange directly with a counterparty outside the platform.

If you have questions: **support@pharmaproc.com**.

## 2. Data we collect

### 2.1 Account & identity
- Name, email, password hash (bcrypt), phone, avatar, role (platform_owner, platform_admin, organization_admin, organization_member), user type (PLATFORM / ORGANIZATION), last login, verification tokens, email-verification resend counters for abuse prevention.

### 2.2 Organization profile
- Name, slug, type (PHARMACY, SUPPLIER, DISTRIBUTOR, BUYER), status, email, phone, address, city, municipality, state, country, pinCode, taxId, website, logo, contact person/user, currency (ISO 4217), discoveryScope (CITY / MUNICIPALITY / STATE / COUNTRY / ANYWHERE), referral and ownership.

### 2.3 Procurement data you create
- **RFQs & items:** rfqNumber, title, description, status (DRAFT, SENT, IN_REVIEW, CLOSED, CANCELLED), type (STANDARD / URGENT), deadline, maxQuotations, supplier invitations.
- **Quotations & items:** unit price, quantity, availability (FULL / PARTIAL / UNAVAILABLE), version history on resubmit, supplier notes.
- **Award allocations & purchase orders:** split awards, quantities, prices, delivery details.
- **Catalogs:** pharmacy catalog imports (status: PENDING, OCR_PROCESSING, CLASSIFYING, REVIEW_REQUIRED, COMPLETED, FAILED), OCR/classification outputs, supplier catalogs/products, images, product names and mappings.

### 2.4 Verification
- Organization verification status, documents, document number, history, policy/grace-period config (e.g. IMMEDIATE or GRACE_PERIOD 30 days), deadlines and review actions. Documents are stored encrypted at rest and access-logged.

### 2.5 Billing (when enabled)
- Plan, price, currency, billing interval, provider (Paddle — sandbox / production), subscription status (TRIALING, ACTIVE, PAST_DUE, CANCELED, etc.), history, intents, and entitlement usage counters. PharmaProc does not store full card numbers; payments are processed by Paddle.

### 2.6 Communications & support
- Notifications (in-app + email), email preferences, activity feed, audit logs (when enableAuditLogging is on), support messages.

### 2.7 Technical & cookies
- IP, device/browser, timestamps, pages/actions, performance logs, auth cookies (httpOnly access + refresh tokens), and preference cookies. See §9.

We do not intentionally collect sensitive health data about patients. Do not upload patient-identifying data in RFQs or catalogs.

## 3. How we use data

- Provide and operate the marketplace (auth, multi-tenancy, RFQ/quotation/award/PO flows, optimization comparison, supplier intelligence, notifications, admin operations).
- Verify organizations and prevent fraud/abuse (rate limiting, resend cooldowns, discoveryScope enforcement).
- Process subscriptions and enforce entitlements/limits (e.g. rfq, quotation, purchase_orders, catalog_import, urgent_order).
- Send transactional emails (verification, invites, RFQ/quotation updates, PO confirmations) via Console / Mailpit / Resend depending on EMAIL_PROVIDER.
- Audit, debug, and secure the service (audit logs, maintenance mode messaging).
- Comply with legal obligations and enforce our Terms.

## 4. Legal bases

Where GDPR applies: contract (to provide the service), legitimate interests (security, improvement, B2B marketplace operation), consent (where you give it, e.g. marketing — withdraw anytime), and legal obligation.

## 5. Sharing

- **Counterparties:** RFQ details and quotations are shared only with invited/relevant organizations on a need-to-know basis.
- **Service providers (processors):** Hosting/DB, Paddle (billing), Resend/Mailpit (email), storage for uploads. Under contract and only for platform purposes.
- **Platform admins:** Limited admin access to organizations, users, RFQs, verification and subscriptions for support and compliance.
- **Legal/safety:** When required by law or to protect rights and safety.

We do not sell your personal data.

## 6. Retention

- Account/org and procurement records: while your account/org is active and as required for audit/legal retention. Soft-deleted records keep deletedAt for recovery/audit then are purged per retention schedule.
- Verification tokens, password-reset tokens and refresh tokens: expire per TTL and are revoked on reset.
- Audit/activity logs: retained while enableAuditLogging is on and per legal requirements.
- You may request deletion subject to legal and transaction-record obligations (e.g. completed POs must be retained).

## 7. Security

Bcrypt (cost 12) for passwords, short-lived JWT access tokens (15 min) with rotating refresh tokens, HTTPS, httpOnly secure cookies (cross-subdomain in production), tenant isolation by organizationId, role/permission guards, throttling, input validation (class-validator), and encrypted storage for verification documents. No system is 100% secure — report issues to support@pharmaproc.com.

## 8. International transfers

Data may be processed in the region where our infrastructure and processors operate. Where required, we use appropriate safeguards (e.g. SCCs).

## 9. Cookies

- **Essential:** access_token / refresh_token (httpOnly), session, CSRF where applicable.
- **Preferences:** language, dashboard prefs.
- **Analytics (if enabled):** aggregated usage. You can block non-essential cookies in your browser, but essential cookies are required to stay logged in.

## 10. Your rights

Depending on jurisdiction (GDPR, etc.): access, correction, deletion, portability, restriction, objection, and complaint to your supervisory authority. Platform admins can update profile data; for cross-org requests contact support@pharmaproc.com. We verify identity before acting.

## 11. Children

The service is for business users 18+. No knowing collection from children.

## 12. Changes

We will update the content and updatedAt shown on /legal/privacy and notify via in-app/email for material changes. Continued use after the effective date constitutes acceptance.

## 13. Contact & DPA

Questions, requests, or to request our DPA: **support@pharmaproc.com**. For billing privacy, also see Paddle's privacy policy.

---

*This template is provided for transparency and does not constitute legal advice. Have counsel review before production use.*
`;

const DEFAULT_TERMS_OF_SERVICE = `# Terms of Service

**Effective date:** 5 September 2026
**Last updated:** 5 September 2026
**Operator:** PharmaProc (Xupyter Solutions) — support@pharmaproc.com — https://app.pharmaproc.com

These Terms govern your access to and use of the PharmaProc pharmaceutical procurement platform.

## 1. Agreement

By creating an account, joining an organization, or using PharmaProc, you agree to these Terms and our Privacy Policy. If you act on behalf of an organization, you represent you have authority to bind it.

## 2. Definitions

- **Platform:** the PharmaProc web app, API, and related services.
- **Pharmacy / Buyer:** organization that creates RFQs and issues purchase orders.
- **Supplier / Distributor:** organization that submits quotations and fulfills orders.
- **RFQ:** request for quotation with items, deadline, type (STANDARD / URGENT), status (DRAFT → SENT → IN_REVIEW → CLOSED / CANCELLED), and supplier invitations.
- **Quotation:** supplier's per-item price/availability response (FULL / PARTIAL / UNAVAILABLE) with version history on resubmit.
- **Award & PO:** allocation of quantities/prices to suppliers and resulting purchase orders.

## 3. Eligibility & accounts

- 18+ and capable of forming a binding contract. Business use only.
- Provide accurate information, keep credentials confidential, and notify us of compromise.
- One natural person per account. You are responsible for all activity under your account and organization.

## 4. Organizations & multi-tenancy

- Each user belongs to at most one organization (organizationId). All tenant-scoped data is isolated.
- Organization roles: platform_owner, platform_admin, organization_admin, organization_owner, organization_member. Permissions are enforced server-side.
- DiscoveryScope (CITY / MUNICIPALITY / STATE / COUNTRY / ANYWHERE) controls supplier discoverability; it does not guarantee inclusion in any RFQ.

## 5. Marketplace role

PharmaProc is a **marketplace and workflow tool**, not a party to transactions between pharmacies and suppliers. We do not take title to goods, set prices, or guarantee supplier performance. Pharmacies and suppliers are solely responsible for their offers, acceptances, compliance (including pharma licensing), and fulfillment. Verify counterparties independently.

## 6. RFQs, quotations, awards, and purchase orders

- Pharmacies must provide accurate, lawful RFQ details. Do not include patient data.
- Supplier invitations are per-RFQ. Invited suppliers may submit quotations before the deadline and maxQuotations limit.
- Quotations are versioned on resubmit; optimization is deterministic on the same inputs.
- Awards/POs reflect pharmacy decisions via the platform; they do not replace any required written contract or regulatory step between parties.

## 7. Verification

When organizationVerificationEnabled is on, verification may be IMMEDIATE or after a grace period (e.g. 30 days). Under review / action-required / suspended statuses may limit marketplace access. Submitting false documents or bypassing verification is prohibited and may result in suspension.

## 8. Supplier catalogs & uploads

- You represent you have rights to upload product images and catalog files.
- You grant PharmaProc a license to host, process (OCR/classify), display and cache uploads solely to operate the service.
- We may reject or remove uploads that violate law, IP, or these Terms.

## 9. Billing & subscriptions (when billingEnabled)

- Plans, prices, intervals and features are per the pricing page / plan. Payments are processed by **Paddle** (sandbox or production per billingMode).
- Subscriptions may require an active plan for pharmacies and/or suppliers (requireSubscriptionPharmacy / requireSubscriptionSupplier) and may become effective on a future date (subscriptionRequirementEffectiveAt*).
- Entitlements (rfq, quotation, purchase_orders, catalog_import, supplier_management, quotation_comparison, urgent_order, etc.) and limits are enforced; excess usage is blocked with FEATURE_NOT_ALLOWED.
- Taxes, fees, renewals, trials and cancellations are as presented at checkout and via Paddle. Refunds per Paddle and plan terms.

## 10. Acceptable use

You will not: violate law or pharma regulations; misrepresent identity or organization; scrape beyond documented APIs; attempt to access another tenant's data; upload malware; interfere with rate limits or security controls; submit fake RFQs/quotations; or use the platform to facilitate illicit sale of controlled substances.

## 11. IP & feedback

The platform, including code, branding, SEO assets and generated reference docs, is owned by us/licensors. Your organization data and uploads remain yours. Feedback you provide may be used without obligation.

## 12. Warranties & disclaimers

The platform is provided **"as is"** and **"as available"** without warranties of any kind. We do not warrant uninterrupted or error-free operation, or that optimization results, supplier rankings or catalog classification are error-free.

## 13. Limitation of liability

To the maximum extent permitted by law, PharmaProc's aggregate liability arising from the platform is limited to the amount you paid to PharmaProc in the 12 months preceding the claim (or €100 if no paid plan). We are not liable for indirect, incidental, consequential, or lost-profit damages, nor for transactions between users.

## 14. Indemnity

You will indemnify and hold harmless PharmaProc against claims arising from your organization data, uploads, transactions, or violation of these Terms or law.

## 15. Suspension & termination

We may suspend or terminate access for breach, verification failure, fraud/abuse, or legal risk (including suspending the organization, blocking logins except for tenant-open routes needed to show suspension and allow sign-out). You may close your account per the app; some data is retained for audit/legal as per the Privacy Policy.

## 16. Changes

We may update these Terms and will update the content and termsOfServiceUpdatedAt shown at /legal/terms. Material changes will be notified in-app/email. Continued use after the effective date is acceptance.

## 17. Governing law & disputes

Unless otherwise required by law, these Terms are governed by the laws applicable at Xupyter Solutions' principal place of business, without regard to conflicts rules. Venue as specified in any separate enterprise agreement, otherwise competent courts at that seat.

## 18. Contact

Support and legal notices: **support@pharmaproc.com**.

---

*Template for product use — not legal advice. Have counsel review for your jurisdiction, regulatory regime, and billing setup before production.*
`;

const DEFAULT_SOCIAL_LINKS = {
  socialLinkedinUrl: 'https://www.linkedin.com/company/pharmaproc',
  socialTwitterUrl: 'https://twitter.com/pharmaproc',
  socialFacebookUrl: 'https://www.facebook.com/pharmaproc',
  socialInstagramUrl: 'https://www.instagram.com/pharmaproc',
};

export async function seedPlatformSettings(prisma: PrismaClient) {
  console.log('  → Seeding platform settings...');

  const existing = await prisma.platformSettings.findFirst();

  if (existing) {
    const needsPrivacy = existing.privacyPolicy == null;
    const needsTerms = existing.termsOfService == null;
    const existingAny = existing as unknown as Record<string, unknown>;
    const needsSocial =
      existingAny['socialLinkedinUrl'] == null &&
      existingAny['socialTwitterUrl'] == null &&
      existingAny['socialFacebookUrl'] == null &&
      existingAny['socialInstagramUrl'] == null;
    // Backfill missing legal docs and dummy social links (when all social are empty)
    if (needsPrivacy || needsTerms || needsSocial) {
      const updated = await prisma.platformSettings.update({
        where: { id: existing.id },
        data: {
          ...(needsPrivacy
            ? { privacyPolicy: DEFAULT_PRIVACY_POLICY, privacyPolicyUpdatedAt: new Date() }
            : {}),
          ...(needsTerms
            ? { termsOfService: DEFAULT_TERMS_OF_SERVICE, termsOfServiceUpdatedAt: new Date() }
            : {}),
          ...(needsSocial ? DEFAULT_SOCIAL_LINKS : {}),
        },
      });
      console.log('    ✓ Platform settings backfilled with legal docs & social links');
      return updated;
    }
    console.log('    ✓ Platform settings already exist');
    return existing;
  }

  const settings = await prisma.platformSettings.create({
    data: {
      platformName: 'PharmaProc',
      supportEmail: 'support@pharmaproc.com',
      platformUrl: process.env.PLATFORM_URL || 'https://app.pharmaproc.com',
      allowSelfRegistration: true,
      requireEmailVerification: true,
      enableAuditLogging: true,
      maintenanceMode: false,
      maintenanceMessage: null,
      maxUsersPerOrganization: 100,
      billingEnabled: true,
      requireSubscriptionPharmacy: false,
      requireSubscriptionSupplier: false,
      subscriptionRequirementEffectiveAtPharmacy: null,
      subscriptionRequirementEffectiveAtSupplier: null,
      privacyPolicy: DEFAULT_PRIVACY_POLICY,
      termsOfService: DEFAULT_TERMS_OF_SERVICE,
      privacyPolicyUpdatedAt: new Date(),
      termsOfServiceUpdatedAt: new Date(),
      ...DEFAULT_SOCIAL_LINKS,
    },
  });

  console.log('    ✓ Platform settings created with legal docs & social links');
  return settings;
}
