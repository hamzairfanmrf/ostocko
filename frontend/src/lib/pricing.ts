export interface EffectivePricingInput {
  unitPrice: number;
  discountPercent: number;
  promoQuantity: number;
  freeUnits: number;
  orderedQty: number;
}

export interface EffectivePricingResult {
  effectiveTotal: number;
  effectiveUnitCost: number;
  totalFreeUnits: number;
}

/**
 * Mirrors the backend comparison engine (calculateEffectivePricing):
 * the buyer never pays for the free units from a Buy/Get promo.
 */
export function calculateEffectivePricing(input: EffectivePricingInput): EffectivePricingResult {
  const priceAfterDiscount = input.unitPrice * (1 - input.discountPercent / 100);
  let totalFree = 0;
  if (input.promoQuantity > 0 && input.freeUnits > 0) {
    totalFree = Math.floor(input.orderedQty / input.promoQuantity) * input.freeUnits;
  } else if (input.freeUnits > 0) {
    totalFree = input.freeUnits;
  }
  const effectiveQty = Math.max(0, input.orderedQty - totalFree);
  const effectiveTotal = Math.round(priceAfterDiscount * effectiveQty * 100) / 100;
  const effectiveUnitCost =
    Math.round((effectiveTotal / input.orderedQty) * 10000) / 10000;
  return { effectiveTotal, effectiveUnitCost, totalFreeUnits: totalFree };
}