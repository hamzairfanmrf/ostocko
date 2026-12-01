export const ROUTES = {
  ADMIN_LOGIN: '/admin/login',
  PORTAL_LOGIN: '/portal/login',
  REGISTER: '/register',
  CONFIRM_EMAIL_WITH_EMAIL: (email: string) => `/confirm-email/${encodeURIComponent(email)}`,
  RESET_PASSWORD: '/reset-password',
  VERIFY_EMAIL: '/verify-email',
  ACCEPT_INVITE: '/accept-invite',
  SUSPENDED: '/suspended',

  DASHBOARD: '/app/dashboard',
  ADMIN_DASHBOARD: '/admin/dashboard',

  PROFILE: '/app/profile',
  ADMIN_PROFILE: '/admin/profile',

  PROCUREMENT: '/app/procurement',
  PROCUREMENT_NEW: '/app/procurement/new',
  PROCUREMENT_URGENT: '/app/procurement/urgent',
  PROCUREMENT_URGENT_DETAIL: (id: string) => `/app/procurement/urgent/${id}`,
  PROCUREMENT_DETAIL: (id: string) => `/app/procurement/${id}`,
  PROCUREMENT_OPTIMIZE: (id: string) => `/app/procurement/${id}/optimize`,
  PROCUREMENT_QUOTATIONS: (id: string) => `/app/procurement/${id}/quotations`,
  PROCUREMENT_QUOTATIONS_COMPARE: (id: string) => `/app/procurement/${id}/quotations/compare`,

  QUOTATIONS: '/app/quotations',
  QUOTATIONS_NEW: '/app/quotations/new',
  QUOTATION_DETAIL: (id: string) => `/app/quotations/${id}`,
  QUOTATION_EDIT: (id: string) => `/app/quotations/${id}/edit`,

  SUPPLIERS: '/app/suppliers',
  SUPPLIER_DETAIL: (id: string) => `/app/suppliers/${id}`,

  NOTIFICATIONS: '/app/notifications',
  NOTIFICATION_PREFERENCES: '/app/notifications/preferences',

  SETTINGS_ORGANIZATION: '/app/organization',
  SETTINGS_ORGANIZATION_USERS: '/app/organization/users',
  SETTINGS_ORGANIZATION_INVITATIONS: '/app/organization/invitations',

  ORGANIZATION_PROFILE: (id: string) => `/app/organizations/${id}`,

  ADMIN_ORGANIZATIONS: '/admin/organizations',
  ADMIN_ORGANIZATION_DETAIL: (id: string) => `/admin/organizations/${id}`,
  ADMIN_USERS: '/admin/users',
  ADMIN_PLATFORM_USERS: '/admin/platform-users',
  ADMIN_PLATFORM: '/admin/platform',
  ADMIN_CLASSIFICATION: '/admin/classification',
  ADMIN_VERIFICATION: '/admin/verification',
  ADMIN_VERIFICATION_DETAIL: (id: string) => `/admin/verification/${id}`,

  ADMIN_BILLING: '/admin/billing',
  ADMIN_BILLING_PROVIDERS: '/admin/billing/providers',
  ADMIN_BILLING_PLANS: '/admin/billing/plans',
  ADMIN_BILLING_PLAN_DETAIL: (id: string) => `/admin/billing/plans/${id}`,
  ADMIN_BILLING_FEATURES: '/admin/billing/features',
  ADMIN_BILLING_SUBSCRIPTIONS: '/admin/subscriptions',
  ADMIN_BILLING_SUBSCRIPTION_DETAIL: (id: string) => `/admin/subscriptions/${id}`,

  BILLING_PRICING: '/billing/pricing',
  BILLING_MANAGE: '/app/billing',
  BILLING_CHECKOUT_SUCCESS: '/billing/checkout/success',
  BILLING_CHECKOUT_CANCEL: '/billing/checkout/cancel',

  PURCHASE_ORDERS: '/app/purchase-orders',
  PURCHASE_ORDER_DETAIL: (id: string) => `/app/purchase-orders/${id}`,

  CATALOG_IMPORTS: '/app/catalog-imports',
  CATALOG_IMPORT_DETAIL: (id: string) => `/app/catalog-imports/${id}`,

  SUPPLIER_PRODUCTS: '/app/supplier-products',
  SUPPLIER_CATALOGS: '/app/supplier-catalogs',
  SUPPLIER_CATALOG_DETAIL: (id: string) => `/app/supplier-catalogs/${id}`,

  // External supplier portal (public, token-based)
  PORTAL: (token: string) => `/portal/${token}`,

  LEGAL_TERMS: '/legal/terms',
  LEGAL_PRIVACY: '/legal/privacy',
} as const;
