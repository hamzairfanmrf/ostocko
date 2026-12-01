import {
  Building2,
  Settings,
  LayoutDashboard,
  Shield,
  UserCog,
  Sparkles,

  CreditCard,
  ReceiptText,
  ListChecks,
  BadgeDollarSign,
  Layers,
} from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import type { NavSection } from '@/components/shell/Sidebar';

export const adminNav: NavSection[] = [
  {
    labelKey: 'admin.platform',
    items: [
      { labelKey: 'admin.dashboard', href: ROUTES.ADMIN_DASHBOARD, icon: LayoutDashboard },
      { labelKey: 'admin.platformUsers', href: ROUTES.ADMIN_PLATFORM_USERS, icon: Shield },
      {
        labelKey: 'admin.billing',
        href: ROUTES.ADMIN_BILLING,
        icon: CreditCard,
        children: [
          { labelKey: 'admin.billingProviders', href: ROUTES.ADMIN_BILLING_PROVIDERS, icon: ReceiptText },
          { labelKey: 'admin.billingPlans', href: ROUTES.ADMIN_BILLING_PLANS, icon: BadgeDollarSign },
          { labelKey: 'admin.billingFeatures', href: ROUTES.ADMIN_BILLING_FEATURES, icon: ListChecks },
        ],
      },
      {
        labelKey: 'admin.platform',
        href: ROUTES.ADMIN_PLATFORM,
        icon: Settings,
      },
      {
        labelKey: 'admin.settingsClassification',
        href: ROUTES.ADMIN_CLASSIFICATION,
        icon: Sparkles,
      },
    ],
  },
  {
    labelKey: 'admin.organization',
    items: [
      { labelKey: 'admin.organizations', href: ROUTES.ADMIN_ORGANIZATIONS, icon: Building2 },
      { labelKey: 'adminVerification.navLabel', href: ROUTES.ADMIN_VERIFICATION, icon: Shield },
      { labelKey: 'admin.users', href: ROUTES.ADMIN_USERS, icon: UserCog },
      { labelKey: 'admin.subscriptions', href: ROUTES.ADMIN_BILLING_SUBSCRIPTIONS, icon: Layers },
    ],
  },
];