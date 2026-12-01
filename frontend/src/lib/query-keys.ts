/**
 * Centralized Query Key Factory
 * All TanStack Query keys must be defined here for consistency and type safety
 */

export const queryKeys = {
  // Users
  users: {
    all: ['users'] as const,
    lists: () => [...queryKeys.users.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.users.lists(), filters] as const,
    details: () => [...queryKeys.users.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.users.details(), id] as const,
  },

  // Organizations
  organizations: {
    all: ['organizations'] as const,
    lists: () => [...queryKeys.organizations.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.organizations.lists(), filters] as const,
    details: () => [...queryKeys.organizations.all, 'detail'] as const,
    detail: (id: string) =>
      [...queryKeys.organizations.details(), id] as const,
    settings: () => [...queryKeys.organizations.all, 'settings'] as const,
    billing: {
      all: () => [...queryKeys.organizations.all, 'billing'] as const,
      plans: () => [...queryKeys.organizations.billing.all(), 'plans'] as const,
      subscription: () =>
        [...queryKeys.organizations.billing.all(), 'subscription'] as const,
      latestSubscription: () =>
        [...queryKeys.organizations.billing.all(), 'subscription', 'latest'] as const,
      status: () =>
        [...queryKeys.organizations.billing.all(), 'status'] as const,
      checkout: () =>
        [...queryKeys.organizations.billing.all(), 'checkout'] as const,
      history: (filters?: Record<string, unknown>) =>
        [...queryKeys.organizations.billing.all(), 'history', filters] as const,
      scheduledChanges: () =>
        [...queryKeys.organizations.billing.all(), 'scheduledChanges'] as const,
    },
    suppliers: () => [...queryKeys.organizations.all, 'suppliers'] as const,
    suppliersLists: () => [...queryKeys.organizations.suppliers(), 'list'] as const,
    suppliersList: (filters?: Record<string, unknown>) =>
      [...queryKeys.organizations.suppliersLists(), filters] as const,
    supplierDetail: (id: string) => [...queryKeys.organizations.suppliers(), 'detail', id] as const,
    publicProfile: (id: string) =>
      [...queryKeys.organizations.all, 'public-profile', id] as const,
    currentProfile: () =>
      [...queryKeys.organizations.all, 'current-profile'] as const,
    stats: () => [...queryKeys.organizations.all, 'stats'] as const,
  },

  // Roles
  roles: {
    all: ['roles'] as const,
    lists: () => [...queryKeys.roles.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.roles.lists(), filters] as const,
    details: () => [...queryKeys.roles.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.roles.details(), id] as const,
  },

  // Invitations
  invitations: {
    all: ['invitations'] as const,
    lists: () => [...queryKeys.invitations.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.invitations.lists(), filters] as const,
    details: () => [...queryKeys.invitations.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.invitations.details(), id] as const,
  },

  // Organization invitations (invite an external org to join the platform)
  organizationInvites: {
    all: ['organizationInvites'] as const,
    lists: () => [...queryKeys.organizationInvites.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.organizationInvites.lists(), filters] as const,
    validate: (token: string) =>
      [...queryKeys.organizationInvites.all, 'validate', token] as const,
  },

  // Settings
  settings: {
    all: ['settings'] as const,
    organization: () => [...queryKeys.settings.all, 'organization'] as const,
    platform: () => [...queryKeys.settings.all, 'platform'] as const,
  },

  // Public branding (logo/favicon/SEO) — cached aggressively, shared site-wide
  branding: {
    all: ['branding'] as const,
    public: () => [...queryKeys.branding.all, 'public'] as const,
  },

  // Public pricing (marketing — no auth, GET /public/billing/plans?organizationType=PHARMACY|SUPPLIER)
  public: {
    all: ['public'] as const,
    billing: {
      all: () => [...queryKeys.public.all, 'billing'] as const,
      plans: (organizationType?: string) =>
        organizationType
          ? ([...queryKeys.public.billing.all(), 'plans', organizationType] as const)
          : ([...queryKeys.public.billing.all(), 'plans'] as const),
      features: () => [...queryKeys.public.billing.all(), 'features'] as const,
    },
    topProducts: (limit?: number) =>
      limit != null
        ? ([...queryKeys.public.all, 'top-products', limit] as const)
        : ([...queryKeys.public.all, 'top-products'] as const),
  },

  // Dashboard
  dashboard: {
    all: ['dashboard'] as const,
    pharmacy: () => [...queryKeys.dashboard.all, 'pharmacy'] as const,
    supplier: () => [...queryKeys.dashboard.all, 'supplier'] as const,
  },

  // Classification
  classification: {
    all: ['classification'] as const,
    detail: () => [...queryKeys.classification.all, 'detail'] as const,
  },

  // RFQ
  rfqs: {
    all: ['rfqs'] as const,
    lists: () => [...queryKeys.rfqs.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.rfqs.lists(), filters] as const,
    invited: (filters?: Record<string, unknown>) =>
      [...queryKeys.rfqs.all, 'invited', filters] as const,
    urgent: (filters?: Record<string, unknown>) =>
      [...queryKeys.rfqs.all, 'urgent', filters] as const,
    urgentInvited: (filters?: Record<string, unknown>) =>
      [...queryKeys.rfqs.all, 'urgent-invited', filters] as const,
    details: () => [...queryKeys.rfqs.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.rfqs.details(), id] as const,
    items: (id: string, filters?: Record<string, unknown>) =>
      [...queryKeys.rfqs.details(), id, 'items', filters] as const,
    suppliers: (id: string, filters?: Record<string, unknown>) =>
      [...queryKeys.rfqs.details(), id, 'suppliers', filters] as const,
  },

  // Quotations
  quotations: {
    all: ['quotations'] as const,
    lists: () => [...queryKeys.quotations.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.quotations.lists(), filters] as const,
    details: () => [...queryKeys.quotations.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.quotations.details(), id] as const,
    byRfq: (rfqId: string) => [...queryKeys.quotations.all, 'rfq', rfqId] as const,
  },

  // Accepted Quotations (internally still uses AwardAllocation records)
  acceptedQuotations: {
    all: ['acceptedQuotations'] as const,
    byRfq: (rfqId: string) => [...queryKeys.acceptedQuotations.all, 'rfq', rfqId] as const,
  },

  // Purchase Orders
  purchaseOrders: {
    all: ['purchaseOrders'] as const,
    lists: () => [...queryKeys.purchaseOrders.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.purchaseOrders.lists(), filters] as const,
    byRfq: (rfqId: string) => [...queryKeys.purchaseOrders.all, 'rfq', rfqId] as const,
    detail: (id: string) => [...queryKeys.purchaseOrders.all, 'detail', id] as const,
  },


  // Catalog Imports
  catalogImports: {
    all: ['catalogImports'] as const,
    lists: () => [...queryKeys.catalogImports.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.catalogImports.lists(), filters] as const,
    details: () => [...queryKeys.catalogImports.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.catalogImports.details(), id] as const,
    products: (catalogId: string, filters?: Record<string, unknown>) =>
      [...queryKeys.catalogImports.all, 'products', catalogId, filters] as const,
  },

  // Supplier Products (Phase 1)
  supplierProducts: {
    all: ['supplierProducts'] as const,
    lists: () => [...queryKeys.supplierProducts.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.supplierProducts.lists(), filters] as const,
    details: () => [...queryKeys.supplierProducts.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.supplierProducts.details(), id] as const,
    publicList: (orgId: string, filters?: Record<string, unknown>) =>
      [...queryKeys.supplierProducts.all, 'public', orgId, filters] as const,
  },

  // Supplier Catalogs (Phase 2)
  supplierCatalogs: {
    all: ['supplierCatalogs'] as const,
    lists: () => [...queryKeys.supplierCatalogs.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.supplierCatalogs.lists(), filters] as const,
    details: () => [...queryKeys.supplierCatalogs.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.supplierCatalogs.details(), id] as const,
    products: (catalogId: string, filters?: Record<string, unknown>) =>
      [...queryKeys.supplierCatalogs.all, 'products', catalogId, filters] as const,
    publicList: (orgId: string, filters?: Record<string, unknown>) =>
      [...queryKeys.supplierCatalogs.all, 'public', orgId, filters] as const,
  },

  // Notifications
  notifications: {
    all: ['notifications'] as const,
    lists: () => [...queryKeys.notifications.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...queryKeys.notifications.lists(), filters] as const,
    unreadCount: () => [...queryKeys.notifications.all, 'unread-count'] as const,
    preferences: () => [...queryKeys.notifications.all, 'preferences'] as const,
  },

  // Verification
  verification: {
    all: ['verification'] as const,
    status: () => [...queryKeys.verification.all, 'status'] as const,
  },

  // Admin
  admin: {
    dashboard: {
      all: ['admin', 'dashboard'] as const,
      stats: () => [...queryKeys.admin.dashboard.all, 'stats'] as const,
    },
    users: {
      all: ['admin', 'users'] as const,
      lists: () => [...queryKeys.admin.users.all, 'list'] as const,
      list: (filters?: Record<string, unknown>) =>
        [...queryKeys.admin.users.lists(), filters] as const,
      details: () => [...queryKeys.admin.users.all, 'detail'] as const,
      detail: (id: string) =>
        [...queryKeys.admin.users.details(), id] as const,
    },
    organizations: {
      all: ['admin', 'organizations'] as const,
      lists: () => [...queryKeys.admin.organizations.all, 'list'] as const,
      list: (filters?: Record<string, unknown>) =>
        [...queryKeys.admin.organizations.lists(), filters] as const,
      details: () =>
        [...queryKeys.admin.organizations.all, 'detail'] as const,
      detail: (id: string) =>
        [...queryKeys.admin.organizations.details(), id] as const,
    },
    verification: {
      all: ['admin', 'verification'] as const,
      list: (filters?: Record<string, unknown>) =>
        [...queryKeys.admin.verification.all, 'list', filters] as const,
      detail: (orgId: string) =>
        [...queryKeys.admin.verification.all, 'detail', orgId] as const,
      documents: (orgId: string) =>
        [...queryKeys.admin.verification.all, 'documents', orgId] as const,
      history: (orgId: string, page?: number, limit?: number) =>
        [
          ...queryKeys.admin.verification.all,
          'history',
          orgId,
          page,
          limit,
        ] as const,
      policy: () => [...queryKeys.admin.verification.all, 'policy'] as const,
    },
    billing: {
      all: ['admin', 'billing'] as const,
      appMode: () => [...queryKeys.admin.billing.all, 'app-mode'] as const,
      providers: () => [...queryKeys.admin.billing.all, 'providers'] as const,
      provider: (id: string) =>
        [...queryKeys.admin.billing.providers(), id] as const,
      providerEvents: (id: string) =>
        [...queryKeys.admin.billing.providers(), id, 'events'] as const,
      plans: () => [...queryKeys.admin.billing.all, 'plans'] as const,
      list: (filters?: Record<string, unknown>) =>
        [...queryKeys.admin.billing.plans(), 'list', filters] as const,
      plan: (id: string) =>
        [...queryKeys.admin.billing.plans(), 'detail', id] as const,
      prices: (planId: string) =>
        [...queryKeys.admin.billing.plans(), planId, 'prices'] as const,
      features: () => [...queryKeys.admin.billing.all, 'features'] as const,
      planFeatures: (planId: string) =>
        [...queryKeys.admin.billing.plans(), planId, 'features'] as const,
      trials: (planId: string) =>
        [...queryKeys.admin.billing.plans(), planId, 'trials'] as const,
      subscriptions: (filters?: Record<string, unknown>) =>
        [...queryKeys.admin.billing.all, 'subscriptions', filters] as const,
      subscription: (id: string) =>
        [...queryKeys.admin.billing.all, 'subscriptions', id] as const,
      pendingIntents: () =>
        [...queryKeys.admin.billing.all, 'subscriptions', 'pending-intents'] as const,
    },
  },
} as const;
