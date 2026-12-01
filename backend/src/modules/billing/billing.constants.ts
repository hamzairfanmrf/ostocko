/** Audit entity names for billing records (platform-scoped, no org). */
export const BILLING_ENTITIES = {
  PROVIDER: 'BillingProvider',
  PLAN: 'Plan',
  PLAN_PRICE: 'PlanPrice',
  PLAN_FEATURE: 'PlanFeature',
  FEATURE: 'Feature',
  PLAN_TRIAL: 'PlanTrial',
  CUSTOMER: 'BillingCustomer',
  SUBSCRIPTION: 'OrganizationSubscription',
} as const;

/**
 * Local subscription statuses that count as "active" for the one-active-subscription
 * guard and for what the org-facing API exposes as the current subscription.
 */
export const ACTIVE_SUBSCRIPTION_STATUSES = [
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'PAUSED',
] as const;

/**
 * Statuses that count as usable for feature-entitlement gating. PAUSED is
 * excluded: a paused subscription blocks new writes (the org can resume), while
 * still counting as "current" for the one-active-subscription guard above.
 */
export const ENTITLEMENT_STATUSES = ['TRIALING', 'ACTIVE', 'PAST_DUE'] as const;

/**
 * Currencies supported for plan pricing (add/edit plan).
 * Must be a subset of Paddle's supported currency codes — Paddle rejects
 * any other code with `unit_price.currency_code must be one of ...`.
 * See https://developer.paddle.com/errors/shared/bad_request
 * Paddle does NOT support DZD or AED, so they are intentionally excluded.
 */
export const PADDLE_SUPPORTED_CURRENCIES = [
  'ARS',
  'AUD',
  'BRL',
  'CAD',
  'CHF',
  'CLP',
  'CNY',
  'COP',
  'CZK',
  'DKK',
  'EUR',
  'GBP',
  'HKD',
  'HUF',
  'ILS',
  'INR',
  'JPY',
  'KRW',
  'MXN',
  'NOK',
  'NZD',
  'PEN',
  'PLN',
  'RUB',
  'SEK',
  'SGD',
  'THB',
  'TRY',
  'TWD',
  'UAH',
  'USD',
  'VND',
  'ZAR',
] as const;

/** Currencies allowed when creating/editing a plan price via the admin API.
 *  Currently restricted to Paddle-supported currencies because Paddle is the
 *  only wired provider (ProviderRegistry). If a future provider supports DZD/AED,
 *  extend this list and add per-provider validation in BillingProviderSyncService.
 */
export const BILLING_CURRENCIES = PADDLE_SUPPORTED_CURRENCIES;
export type BillingCurrency = (typeof BILLING_CURRENCIES)[number];

/** Billing intervals allowed for plan prices. Day is not offered in the admin UI; only month/year. */
export const BILLING_INTERVALS = ['month', 'year'] as const;
export type BillingIntervalType = (typeof BILLING_INTERVALS)[number];

/** Feature keys owned/seeded by the backend feature registry. */
export const FEATURE_KEYS = {
  RFQ: 'rfq',
  QUOTATION: 'quotation',
  QUOTATION_COMPARISON: 'quotation_comparison',
  SUPPLIER_MANAGEMENT: 'supplier_management',
  PURCHASE_ORDERS: 'purchase_orders',
  CATALOG_IMPORT: 'catalog_import',
  SUPPLIER_PRODUCTS: 'supplier_products',
  URGENT_ORDER: 'urgent_order',
  URGENT_ORDER_QUOTATION: 'urgent_order_quotation',
} as const;
