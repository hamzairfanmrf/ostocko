import {
  LayoutDashboard,
  ShoppingCart,
  ScrollText,
  Users,
  Building2,
  Package,
  Mail,
  Truck,
  BookOpen,
  CreditCard,
  Send,
  Scale,
  Tag,
  PiggyBank,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  labelKey: string;
  href?: string;
  icon: LucideIcon;
  permission?: string;
  exactMatch?: boolean;
  requiresProfile?: boolean;
  children?: NavItem[];
}

export interface NavSection {
  labelKey: string;
  items: NavItem[];
}

export const pharmacyNav: NavSection[] = [
  {
    labelKey: 'navigation.overview',
    items: [{ labelKey: 'navigation.dashboard', href: '/app/dashboard', icon: LayoutDashboard, permission: 'reports.read' }],
  },
  {
    labelKey: 'navigation.procurement',
    items: [
      { labelKey: 'navigation.urgentRequests', href: '/app/procurement/urgent', icon: Send, permission: 'orders.read', requiresProfile: true },
      { labelKey: 'navigation.requests', href: '/app/procurement', icon: ShoppingCart, permission: 'orders.read', exactMatch: true, requiresProfile: true },
      { labelKey: 'navigation.quotations', href: '/app/quotations', icon: ScrollText, permission: 'orders.read', requiresProfile: true },
      { labelKey: 'navigation.purchaseOrders', href: '/app/purchase-orders', icon: Package, permission: 'orders.read', requiresProfile: true },
    ],
  },
  {
    labelKey: 'navigation.savings',
    items: [
      { labelKey: 'navigation.priceChecks', href: '/app/price-checks', icon: Scale, permission: 'rfq.read', requiresProfile: true },
      { labelKey: 'navigation.deals', href: '/app/deals', icon: Tag, permission: 'rfq.read', requiresProfile: true },
      { labelKey: 'navigation.savingsReport', href: '/app/savings', icon: PiggyBank, permission: 'award.read', requiresProfile: true },
    ],
  },
  {
    labelKey: 'navigation.supplierData',
    items: [
      { labelKey: 'navigation.suppliers', href: '/app/suppliers', icon: Truck, permission: 'products.read', requiresProfile: true },
      { labelKey: 'navigation.catalogs', href: '/app/catalog-imports', icon: BookOpen, permission: 'products.read', requiresProfile: true },
    ],
  },
  {
    labelKey: 'navigation.account',
    items: [
      {
        labelKey: 'navigation.organization',
        href: '/app/organization',
        icon: Building2,
        permission: 'settings.read',
        children: [
          { labelKey: 'navigation.users', href: '/app/organization/users', icon: Users, permission: 'users.read', requiresProfile: true },
          { labelKey: 'navigation.invitations', href: '/app/organization/invitations', icon: Mail, permission: 'users.read', requiresProfile: true },
          { labelKey: 'navigation.organizationInvites', href: '/app/organization/organization-invites', icon: Send, permission: 'users.read', requiresProfile: true },
          { labelKey: 'navigation.billing', href: '/app/billing', icon: CreditCard, permission: 'billing.subscription.read', requiresProfile: true },
        ],
      },
    ],
  },
];

export const supplierNav: NavSection[] = [
  {
    labelKey: 'navigation.overview',
    items: [{ labelKey: 'navigation.dashboard', href: '/app/dashboard', icon: LayoutDashboard, permission: 'reports.read' }],
  },
  {
    labelKey: 'navigation.catalog',
    items: [
      { labelKey: 'navigation.myProducts', href: '/app/supplier-products', icon: Package, permission: 'products.read', requiresProfile: true },
      { labelKey: 'navigation.myCatalogs', href: '/app/supplier-catalogs', icon: BookOpen, permission: 'products.read', requiresProfile: true },
    ],
  },
  {
    labelKey: 'navigation.business',
    items: [
      { labelKey: 'navigation.urgentRequests', href: '/app/procurement/urgent', icon: Send, permission: 'orders.read', requiresProfile: true },
      { labelKey: 'navigation.openRfqs', href: '/app/procurement', icon: ShoppingCart, permission: 'orders.read', exactMatch: true, requiresProfile: true },
      { labelKey: 'navigation.myQuotations', href: '/app/quotations', icon: ScrollText, permission: 'orders.read', requiresProfile: true },
    ],
  },
  {
    labelKey: 'navigation.account',
    items: [
      {
        labelKey: 'navigation.organization',
        href: '/app/organization',
        icon: Building2,
        permission: 'settings.read',
        children: [
          { labelKey: 'navigation.users', href: '/app/organization/users', icon: Users, permission: 'users.read', requiresProfile: true },
          { labelKey: 'navigation.invitations', href: '/app/organization/invitations', icon: Mail, permission: 'users.read', requiresProfile: true },
          { labelKey: 'navigation.organizationInvites', href: '/app/organization/organization-invites', icon: Send, permission: 'users.read', requiresProfile: true },
          { labelKey: 'navigation.billing', href: '/app/billing', icon: CreditCard, permission: 'billing.subscription.read', requiresProfile: true },
        ],
      },
    ],
  },
];

export const languages = [
  { code: 'en', label: 'English' },
  { code: 'fr', label: 'Français' },
];

export function canAccess(item: NavItem, hasPermission: (perm: string) => boolean): boolean {
  if (item.permission && !hasPermission(item.permission)) return false;
  if (item.children) {
    const anyChildAccessible = item.children.some((c) => canAccess(c, hasPermission));
    if (!anyChildAccessible) return false;
  }
  return true;
}
