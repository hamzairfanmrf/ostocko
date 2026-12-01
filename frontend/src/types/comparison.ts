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
  recommendation: ComparisonRecommendation | null;
}

export type RecommendationReasonCode =
  | 'ONLY_SUPPLIER'
  | 'LOWEST_PRICE'
  | 'NEAR_LOWEST_PRICE'
  | 'FULL_STOCK'
  | 'LONGEST_EXPIRY'
  | 'ON_TIME'
  | 'FASTEST_DELIVERY'
  | 'SPLIT_REQUIRED';

export type RecommendationWarningCode =
  | 'PARTIAL_STOCK'
  | 'SHORT_EXPIRY'
  | 'LATE_DELIVERY'
  | 'MOQ_ABOVE_NEED'
  | 'NOT_FULLY_COVERED';

export interface SuggestedAllocation {
  supplierId: string;
  supplierName: string;
  quotationId: string;
  quotationItemId: string;
  quantity: number;
  effectiveUnitCost: number;
}

/** Computed by the backend recommendation engine (weighted, explainable). */
export interface ComparisonRecommendation {
  supplierId: string;
  badge: string;
  /** English fallback; prefer translating reasonCodes. */
  reason: string;
  score?: number;
  reasonCodes?: RecommendationReasonCode[];
  warnings?: RecommendationWarningCode[];
  savingsVsAveragePercent?: number | null;
  /** One entry, or several when the quantity must be split across suppliers. */
  allocations?: SuggestedAllocation[];
  coveredQuantity?: number;
  estimatedTotal?: number;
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
