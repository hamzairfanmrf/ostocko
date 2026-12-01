export type ComparisonPriorityFactor =
  | 'price'
  | 'availability'
  | 'expiry'
  | 'discount'
  | 'freeQty'
  | 'moq';

export const COMPARISON_FACTORS: ComparisonPriorityFactor[] = [
  'price',
  'availability',
  'expiry',
  'discount',
  'freeQty',
  'moq',
];

export interface ComparisonSupplierOffer {
  supplierId: string;
  supplierName: string;
  isExternal: boolean;
  quotationId: string;
  quotationItemId: string;
  unitPrice: number;
  // Currency all money fields on this offer are denominated in — the RFQ
  // owner's preferred currency (same for every offer in the snapshot).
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
  // Tags this offer earned on its product — a tie awards the tag to every
  // supplier at the optimal value (never just the first one).
  winners: ComparisonPriorityFactor[];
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
    /** 0–100 weighted score of the recommended offer. */
    score?: number;
    /** Machine codes the UI translates (see recommendation.engine.ts). */
    reasonCodes?: string[];
    warnings?: string[];
    savingsVsAveragePercent?: number | null;
    /** Suggested purchase — several entries when a split is needed. */
    allocations?: Array<{
      supplierId: string;
      supplierName: string;
      quotationId: string;
      quotationItemId: string;
      quantity: number;
      effectiveUnitCost: number;
    }>;
    coveredQuantity?: number;
    estimatedTotal?: number;
  } | null;
}

export interface ComparisonInsight {
  type: 'price' | 'availability' | 'expiry' | 'discount' | 'freeQty' | 'moq';
  supplierId: string;
  supplierName: string;
  metric: string;
  reason: string;
}

/** A supplier recommended across the whole RFQ — the distinct set of
 * per-product recommendations. One entry when a single supplier covers every
 * product, multiple entries when a supplier wins some products and another
 * wins the rest. */
export interface ComparisonRecommendedSupplier {
  supplierId: string;
  supplierName: string;
  productCount: number;
  totalTags: number;
  products: { rfqItemId: string; productName: string }[];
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
