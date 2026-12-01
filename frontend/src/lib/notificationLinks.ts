import type { NotificationItem } from '@/hooks/useNotifications';
import { ROUTES } from '@/constants/routes';

/**
 * Map a notification to the page that actually produced it — e.g. "new
 * quotation received" opens the quotation detail, not the notifications list.
 *
 * Returns `null` when no deep link can be resolved (callers fall back to the
 * notifications list page).
 */
export function getNotificationRoute(
  n: NotificationItem
): string | null {
  const data = n.data ?? {};
  const str = (key: string): string | undefined =>
    typeof data[key] === 'string' ? (data[key] as string) : undefined;

  const quotationId = str('quotationId');
  const rfqId = str('rfqId');
  const catalogId = str('catalogId');

  switch (n.category) {
    case 'QUOTATION':
      if (quotationId) return ROUTES.QUOTATION_DETAIL(quotationId);
      if (rfqId) return ROUTES.PROCUREMENT_QUOTATIONS(rfqId);
      break;
    case 'RFQ':
    case 'PROCUREMENT':
      if (rfqId) return ROUTES.PROCUREMENT_DETAIL(rfqId);
      break;
    case 'CATALOG':
      if (catalogId) return ROUTES.CATALOG_IMPORT_DETAIL(catalogId);
      break;
    case 'SUBSCRIPTION':
      return ROUTES.BILLING_MANAGE;
    case 'SUPPLIER':
      return ROUTES.SUPPLIERS;
    case 'VERIFICATION':
    case 'ORGANIZATION':
      return ROUTES.SETTINGS_ORGANIZATION;
  }

  return null;
}