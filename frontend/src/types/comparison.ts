export type PriorityFactor = 'price' | 'availability' | 'expiry' | 'discount' | 'freeQty' | 'moq';

export const FACTOR_PRIORITY: PriorityFactor[] = ['price', 'availability', 'expiry', 'discount', 'freeQty', 'moq'];

// Shared "Recommended" shortcut set — used by both the urgent supplier
// comparison sheet and the RFQ comparison page so the default factors and the
// pill behave identically everywhere.
export const RECOMMENDED_FACTORS: PriorityFactor[] = ['price', 'availability', 'expiry', 'discount'];

export const FACTOR_LABEL_KEYS: Record<PriorityFactor, string> = {
  price: 'price',
  availability: 'availability',
  expiry: 'expiry',
  discount: 'discount',
  freeQty: 'freeQty',
  moq: 'moq',
};

export function getFactorLabels(t: (key: string) => string): Record<PriorityFactor, string> {
  return {
    price: t('price'),
    availability: t('availability'),
    expiry: t('expiry'),
    discount: t('discount'),
    freeQty: t('freeQty'),
    moq: t('moq'),
  };
}

export interface ComparisonSupplierOffer {
  supplierId: string;
  supplierName: string;
  isExternal: boolean;
  quotationId: string;
  quotationItemId: string;
  unitPrice: number;
  currency: string;
  discountPercent: number;
  promoQuantity: number | null;
  freeUnits: number | null;
  effectiveUnitCost: number;
  effectiveTotal: number;
  availability: 'FULL' | 'PARTIAL' | 'UNAVAILABLE';
  availableQuantity: number | null;
  expiryDate: string | null;
  leadTimeDays: number | null;
  moq: number | null;
  scores: {
    price: number;
    availability: number;
    expiry: number;
    discount: number;
    freeQty: number;
    moq: number;
  };
  // Tags this offer earned on its product — computed on the backend. A tie
  // awards the tag to every supplier at the optimal value, never just one.
  winners: PriorityFactor[];
}

export interface ComparisonProduct {
  rfqItemId: string;
  productName: string;
  quantity: number;
  awardedQuantity: number;
  remainingQuantity: number;
  specifications: string | null;
  suppliers: ComparisonSupplierOffer[];
  recommendation: {
    supplierId: string;
    badge: string;
    reason: string;
  } | null;
}

export interface ComparisonInsight {
  type: 'price' | 'availability' | 'expiry' | 'discount' | 'freeQty' | 'moq';
  supplierId: string;
  supplierName: string;
  metric: string;
  reason: string;
}

export interface ComparisonRecommendedSupplier {
  supplierId: string;
  supplierName: string;
  productCount: number;
  totalTags: number;
  products: { rfqItemId: string; productName: string }[];
}

export interface ComparisonFactorStats {
  productCount: number;
  supplierCount: number;
  topSupplierIds: string[];
}

export interface ComparisonMeta {
  totalProducts: number;
  totalSuppliers: number;
  bestPriceCount: number;
  bestAvailabilityCount: number;
  bestExpiryCount: number;
  bestDiscountCount: number;
  bestFreeQtyCount: number;
}

export interface ComparisonResponse {
  products: ComparisonProduct[];
  insights: ComparisonInsight[];
  meta: ComparisonMeta;
  recommendedSuppliers: ComparisonRecommendedSupplier[];
}
