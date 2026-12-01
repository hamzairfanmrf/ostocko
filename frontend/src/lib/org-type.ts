export function getOrgTypeLabel(
  type: string | null | undefined,
  t: (key: string) => string,
): string {
  if (type === 'PHARMACY') return t('pharmacy');
  if (type === 'SUPPLIER') return t('supplier');
  if (type === 'DISTRIBUTOR') return t('distributor');
  if (type === 'BUYER') return t('buyer');
  return type || '—';
}
