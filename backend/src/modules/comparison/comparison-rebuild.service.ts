import { Injectable, Logger } from '@nestjs/common';
import { getExchangeRates } from '@xupytersolutions/currency';
import { PrismaService } from '@/prisma/prisma.service';
import {
  RfqRepository,
  QuotationRepository,
  SupplierInvitationRepository,
  AwardAllocationRepository,
} from '@/repositories';
import { deriveAvailability } from '@/common/helpers/availability.helpers';

interface PricingInput {
  unitPrice: number;
  discountPercent: number;
  promoQuantity: number | null;
  freeUnits: number | null;
  orderedQty: number;
}

interface PricingResult {
  effectiveTotal: number;
  effectiveUnitCost: number;
  totalFreeUnits: number;
}

export function calculateEffectivePricing(input: PricingInput): PricingResult {
  const priceAfterDiscount =
    input.unitPrice * (1 - input.discountPercent / 100);
  let totalFree = 0;
  if (
    input.promoQuantity &&
    input.promoQuantity > 0 &&
    input.freeUnits &&
    input.freeUnits > 0
  ) {
    const batches = Math.floor(input.orderedQty / input.promoQuantity);
    totalFree = batches * input.freeUnits;
  } else if (input.freeUnits && input.freeUnits > 0) {
    totalFree = input.freeUnits;
  }
  const effectiveQty = Math.max(0, input.orderedQty - totalFree);
  const effectiveTotal =
    Math.round(priceAfterDiscount * effectiveQty * 100) / 100;
  const effectiveUnitCost =
    Math.round((effectiveTotal / input.orderedQty) * 10000) / 10000;
  return { effectiveTotal, effectiveUnitCost, totalFreeUnits: totalFree };
}

// ---------------------------------------------------------------------------
// Currency context — how offer prices are normalized to the org's preferred
// currency before any comparison/scoring happens.
// ---------------------------------------------------------------------------

interface CurrencyContext {
  /** Base currency (ISO 4217) every stored figure is converted to. */
  baseCurrency: string;
  /** Converts a money value from its quote currency into baseCurrency. */
  convert: (value: number, fromCurrency?: string | null) => number;
  /** Formats a money value (already in baseCurrency) for display. */
  format: (value: number) => string;
}

/**
 * Builds a converter from a live exchange-rate map returned by
 * getExchangeRates(base). Semantics of that map: rate[code] = units of `code`
 * per 1 unit of base. So value in base = value in code / rate[code].
 * Unknown/missing currencies fall back to a 1:1 ratio (no conversion).
 */
export function createCurrencyConverter(
  baseCurrency: string,
  rates: Record<string, number> | null,
): CurrencyContext {
  const base = (baseCurrency || 'USD').toUpperCase();
  const convert = (value: number, fromCurrency?: string | null): number => {
    const from = (fromCurrency || base).toUpperCase();
    if (!from || from === base) return value;
    const rate = rates?.[from];
    if (!rate || rate <= 0) return value;
    return value / rate;
  };
  let currencyFormatter: Intl.NumberFormat | null = null;
  try {
    currencyFormatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: base,
    });
  } catch {
    currencyFormatter = null;
  }
  const format = (value: number): string =>
    currencyFormatter
      ? currencyFormatter.format(value)
      : `$${value.toFixed(2)}`;
  return { baseCurrency: base, convert, format };
}

// ---------------------------------------------------------------------------
// Types for internal computation (mirroring the response types)
// ---------------------------------------------------------------------------
interface SupplierOffer {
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
  availability: string;
  availableQuantity: number | null;
  expiryDate: Date | null;
  leadTimeDays: number | null;
  moq: number | null;
  scorePrice: number;
  scoreAvailability: number;
  scoreExpiry: number;
  scoreDiscount: number;
  scoreFreeQty: number;
  scoreMoq: number;
  totalFreeUnits: number;
}

interface ComputedProduct {
  rfqItemId: string;
  productName: string;
  quantity: number;
  specifications: string | null;
  awardedQuantity: number;
  remainingQuantity: number;
  recommendationSupplierId: string | null;
  recommendationBadge: string | null;
  recommendationReason: string | null;
  offers: SupplierOffer[];
}

interface SupplierAgg {
  name: string;
  totalEffCost: number;
  productCount: number;
  availScore: number;
  expiryScore: number;
  totalDiscount: number;
  freeQtyScore: number;
  moqScore: number;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------
@Injectable()
export class ComparisonRebuildService {
  private readonly logger = new Logger(ComparisonRebuildService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rfqRepo: RfqRepository,
    private readonly quotationRepo: QuotationRepository,
    private readonly invitationRepo: SupplierInvitationRepository,
    private readonly awardRepo: AwardAllocationRepository,
  ) {}

  /** Full rebuild of the comparison read-model for an RFQ. */
  async rebuildForRfq(rfqId: string, organizationId: string): Promise<void> {
    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, organizationId);
    if (!rfq) return;

    const baseCurrency = await this.getOrgCurrency(organizationId);
    const ctx = createCurrencyConverter(
      baseCurrency,
      await this.loadRates(baseCurrency),
    );

    const allRfqItems = rfq.items as Array<{
      id: string;
      productName: string;
      quantity: number;
      specifications: string | null;
      notes: string | null;
    }>;

    const [
      existingAllocations,
      platformInvitations,
      externalInvitations,
      rawQuotations,
    ] = await Promise.all([
      this.awardRepo.findActiveForRfq(rfqId),
      this.invitationRepo.findForRfq(rfqId),
      this.prisma.externalSupplierInvitation.findMany({
        where: { rfqId },
        include: { externalSupplier: { select: { id: true, name: true } } },
        orderBy: { invitedAt: 'asc' },
      }),
      this.quotationRepo.findForRfq(rfqId),
    ]);

    const awardedQtyByItem = new Map<string, number>();
    for (const alloc of existingAllocations) {
      awardedQtyByItem.set(
        alloc.rfqItemId,
        (awardedQtyByItem.get(alloc.rfqItemId) ?? 0) + alloc.awardedQuantity,
      );
    }

    const supplierNames = new Map<string, string>();
    for (const inv of platformInvitations) {
      const org = inv.supplierOrg as { id: string; name: string } | null;
      if (org) supplierNames.set(org.id, org.name);
    }
    for (const extInv of externalInvitations) {
      const ext = extInv.externalSupplier as {
        id: string;
        name: string;
      } | null;
      if (ext) supplierNames.set(ext.id, ext.name);
    }

    const quotationsBySupplier = new Map<
      string,
      { id: string; items: Array<any> }
    >();
    for (const q of rawQuotations as Array<any>) {
      const supplierId = q.organizationId ?? q.externalSupplierId;
      if (!supplierId) continue;
      quotationsBySupplier.set(supplierId, {
        id: q.id,
        items: (q.items as Array<any>).map((item: any) => ({
          id: item.id,
          rfqItemId: item.rfqItemId,
          unitPrice: Number(item.unitPrice),
          currency: item.currency ?? null,
          discountPercent:
            item.discountPercent != null ? Number(item.discountPercent) : 0,
          availableQuantity: item.availableQuantity,
          expiryDate: item.expiryDate,
          leadTimeDays: item.leadTimeDays,
          promoQuantity: item.promoQuantity,
          freeQuantity: item.freeQuantity,
          moq: item.moq,
        })),
      });
    }

    const allSupplierIds = Array.from(quotationsBySupplier.keys());
    const isExternal = new Map<string, boolean>();
    for (const inv of platformInvitations) {
      const org = inv.supplierOrg as { id: string } | null;
      if (org) isExternal.set(org.id, false);
    }
    for (const extInv of externalInvitations) {
      const ext = extInv.externalSupplier as { id: string } | null;
      if (ext) isExternal.set(ext.id, true);
    }

    const allProducts: ComputedProduct[] = allRfqItems.map((rfqItem, idx) =>
      this.computeProduct(
        rfqItem,
        allSupplierIds,
        quotationsBySupplier,
        supplierNames,
        isExternal,
        awardedQtyByItem,
        idx,
        ctx,
      ),
    );

    const insights = this.computeInsights(allProducts, ctx);

    // Persist to read-model
    await this.persistSnapshot(
      rfqId,
      organizationId,
      allProducts,
      insights,
      allSupplierIds.length,
      ctx.baseCurrency,
    );
  }

  /** Incremental rebuild — only recompute products for the given rfqItemIds. */
  async rebuildForItems(
    rfqId: string,
    organizationId: string,
    rfqItemIds: string[],
  ): Promise<void> {
    if (rfqItemIds.length === 0) return;

    const snapshot = await this.prisma.comparisonSnapshot.findUnique({
      where: { rfqId },
    });
    if (!snapshot || snapshot.organizationId !== organizationId) {
      await this.rebuildForRfq(rfqId, organizationId);
      return;
    }

    // If the org's preferred currency changed since the snapshot was built,
    // recompute the whole comparison in the new currency — otherwise the
    // snapshot would end up holding a mix of currencies.
    if (await this.isSnapshotCurrencyStale(rfqId, organizationId)) {
      await this.rebuildForRfq(rfqId, organizationId);
      return;
    }

    const baseCurrency = await this.getOrgCurrency(organizationId);
    const ctx = createCurrencyConverter(
      baseCurrency,
      await this.loadRates(baseCurrency),
    );

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, organizationId);
    if (!rfq) return;

    const allRfqItems = rfq.items as Array<{
      id: string;
      productName: string;
      quantity: number;
      specifications: string | null;
      notes: string | null;
    }>;

    const affectedItems = allRfqItems.filter((i) => rfqItemIds.includes(i.id));
    if (affectedItems.length === 0) return;

    const [existingAllocations, rawQuotations] = await Promise.all([
      this.awardRepo.findActiveForRfq(rfqId),
      this.quotationRepo.findForRfq(rfqId),
    ]);

    const awardedQtyByItem = new Map<string, number>();
    for (const alloc of existingAllocations) {
      awardedQtyByItem.set(
        alloc.rfqItemId,
        (awardedQtyByItem.get(alloc.rfqItemId) ?? 0) + alloc.awardedQuantity,
      );
    }

    const supplierNames = new Map<string, string>();
    const platformInvitations = await this.invitationRepo.findForRfq(rfqId);
    for (const inv of platformInvitations) {
      const org = inv.supplierOrg as { id: string; name: string } | null;
      if (org) supplierNames.set(org.id, org.name);
    }
    const externalInvitations =
      await this.prisma.externalSupplierInvitation.findMany({
        where: { rfqId },
        include: { externalSupplier: { select: { id: true, name: true } } },
      });
    for (const extInv of externalInvitations) {
      const ext = extInv.externalSupplier as {
        id: string;
        name: string;
      } | null;
      if (ext) supplierNames.set(ext.id, ext.name);
    }

    const quotationsBySupplier = new Map<
      string,
      { id: string; items: Array<any> }
    >();
    for (const q of rawQuotations as Array<any>) {
      const supplierId = q.organizationId ?? q.externalSupplierId;
      if (!supplierId) continue;
      quotationsBySupplier.set(supplierId, {
        id: q.id,
        items: (q.items as Array<any>).map((item: any) => ({
          id: item.id,
          rfqItemId: item.rfqItemId,
          unitPrice: Number(item.unitPrice),
          currency: item.currency ?? null,
          discountPercent:
            item.discountPercent != null ? Number(item.discountPercent) : 0,
          availableQuantity: item.availableQuantity,
          expiryDate: item.expiryDate,
          leadTimeDays: item.leadTimeDays,
          promoQuantity: item.promoQuantity,
          freeQuantity: item.freeQuantity,
          moq: item.moq,
        })),
      });
    }

    const allSupplierIds = Array.from(quotationsBySupplier.keys());
    const isExternal = new Map<string, boolean>();
    for (const inv of platformInvitations) {
      const org = inv.supplierOrg as { id: string } | null;
      if (org) isExternal.set(org.id, false);
    }
    for (const extInv of externalInvitations) {
      const ext = extInv.externalSupplier as { id: string } | null;
      if (ext) isExternal.set(ext.id, true);
    }

    // Recompute only affected products
    const recomputed = affectedItems.map((item, idx) =>
      this.computeProduct(
        item,
        allSupplierIds,
        quotationsBySupplier,
        supplierNames,
        isExternal,
        awardedQtyByItem,
        idx,
        ctx,
      ),
    );

    // Delete old DB rows for affected items and insert the recomputed ones.
    await this.prisma.$transaction(async (tx) => {
      const dbProducts = await tx.comparisonProduct.findMany({
        where: { snapshotId: snapshot.id, rfqItemId: { in: rfqItemIds } },
        select: { id: true },
      });
      const dbProductIds = dbProducts.map((p) => p.id);
      if (dbProductIds.length > 0) {
        await tx.comparisonOffer.deleteMany({
          where: { productId: { in: dbProductIds } },
        });
        await tx.comparisonProduct.deleteMany({
          where: { id: { in: dbProductIds } },
        });
      }

      // Recompute insights (full recalc is cheap compared to product computation).
      // Fetch remaining products + recomputed to get the full set.
      const remainingProducts = await tx.comparisonProduct.findMany({
        where: { snapshotId: snapshot.id },
        include: { offers: true },
      });
      const allForInsights: ComputedProduct[] = [
        ...remainingProducts,
        ...recomputed,
      ].map((p) => ({
        rfqItemId: p.rfqItemId,
        productName: p.productName,
        quantity: p.quantity,
        specifications: p.specifications ?? null,
        awardedQuantity: p.awardedQuantity,
        remainingQuantity: p.remainingQuantity,
        recommendationSupplierId: p.recommendationSupplierId,
        recommendationBadge: p.recommendationBadge,
        recommendationReason: p.recommendationReason,
        offers: ('offers' in p ? (p as any).offers : []).map((o: any) => ({
          supplierId: o.supplierId,
          supplierName: o.supplierName,
          isExternal: o.isExternal,
          quotationId: o.quotationId,
          quotationItemId: o.quotationItemId,
          unitPrice: Number(o.unitPrice),
          currency: o.currency ?? null,
          discountPercent: Number(o.discountPercent),
          promoQuantity: o.promoQuantity,
          freeUnits: o.freeUnits,
          effectiveUnitCost: Number(o.effectiveUnitCost),
          effectiveTotal: Number(o.effectiveTotal),
          availableQuantity: o.availableQuantity,
          expiryDate: o.expiryDate,
          leadTimeDays: o.leadTimeDays,
          moq: o.moq,
          scorePrice: Number(o.scorePrice),
          scoreAvailability: Number(o.scoreAvailability),
          scoreExpiry: Number(o.scoreExpiry),
          scoreDiscount: Number(o.scoreDiscount ?? 0),
          scoreFreeQty: Number(o.scoreFreeQty ?? 0),
          scoreMoq: Number(o.scoreMoq ?? 0),
          totalFreeUnits: Number(o.totalFreeUnits ?? 0),
          availability: deriveAvailability(o.availableQuantity, p.quantity),
        })),
      }));
      const newInsights = this.computeInsights(allForInsights, ctx);

      await tx.comparisonInsight.deleteMany({
        where: { snapshotId: snapshot.id },
      });
      if (newInsights.length > 0) {
        await tx.comparisonInsight.createMany({
          data: newInsights.map((ins, i) => ({
            snapshotId: snapshot.id,
            type: ins.type,
            supplierId: ins.supplierId,
            supplierName: ins.supplierName,
            metric: ins.metric,
            reason: ins.reason,
            sortOrder: i,
          })),
        });
      }

      // Re-insert the recomputed products for the affected items (the rows
      // deleted above) together with their offers. Without this, a quotation
      // submit/revise empties the snapshot and the compare page reports no
      // quotations despite submitted ones existing.
      const itemOrder = new Map<string, number>();
      allRfqItems.forEach((item, idx) => itemOrder.set(item.id, idx));
      if (recomputed.length > 0) {
        await tx.comparisonProduct.createMany({
          data: recomputed.map((p) => ({
            snapshotId: snapshot.id,
            rfqItemId: p.rfqItemId,
            productName: p.productName,
            quantity: p.quantity,
            awardedQuantity: p.awardedQuantity,
            remainingQuantity: p.remainingQuantity,
            specifications: p.specifications,
            recommendationSupplierId: p.recommendationSupplierId,
            recommendationBadge: p.recommendationBadge,
            recommendationReason: p.recommendationReason,
            sortOrder: itemOrder.get(p.rfqItemId) ?? 0,
          })),
        });

        const recomputedById = new Map(recomputed.map((p) => [p.rfqItemId, p]));
        const persistedProducts = await tx.comparisonProduct.findMany({
          where: { snapshotId: snapshot.id, rfqItemId: { in: rfqItemIds } },
          orderBy: { sortOrder: 'asc' },
        });

        const offerData: Array<any> = [];
        for (const dbp of persistedProducts) {
          const p = recomputedById.get(dbp.rfqItemId);
          if (!p) continue;
          p.offers.forEach((o, oi) => {
            offerData.push({
              productId: dbp.id,
              supplierId: o.supplierId,
              supplierName: o.supplierName,
              isExternal: o.isExternal,
              quotationId: o.quotationId,
              quotationItemId: o.quotationItemId,
              unitPrice: o.unitPrice,
              currency: o.currency,
              discountPercent: o.discountPercent,
              promoQuantity: o.promoQuantity,
              freeUnits: o.freeUnits,
              effectiveUnitCost: o.effectiveUnitCost,
              effectiveTotal: o.effectiveTotal,
              availableQuantity: o.availableQuantity,
              expiryDate: o.expiryDate,
              leadTimeDays: o.leadTimeDays,
              moq: o.moq,
              scorePrice: o.scorePrice,
              scoreAvailability: o.scoreAvailability,
              scoreExpiry: o.scoreExpiry,
              scoreDiscount: o.scoreDiscount,
              scoreFreeQty: o.scoreFreeQty,
              scoreMoq: o.scoreMoq,
              sortOrder: oi,
            });
          });
        }
        if (offerData.length > 0) {
          await tx.comparisonOffer.createMany({ data: offerData });
        }
      }

      await tx.comparisonSnapshot.update({
        where: { id: snapshot.id },
        data: { computedAt: new Date() },
      });
    });
  }

  /** Lightweight update of awarded/remaining quantities (no score recomputation). */
  async updateAwardedQuantities(rfqId: string): Promise<void> {
    const snapshot = await this.prisma.comparisonSnapshot.findUnique({
      where: { rfqId },
    });
    if (!snapshot) return;

    const allocations = await this.awardRepo.findActiveForRfq(rfqId);
    const awardedQtyByItem = new Map<string, number>();
    for (const alloc of allocations) {
      awardedQtyByItem.set(
        alloc.rfqItemId,
        (awardedQtyByItem.get(alloc.rfqItemId) ?? 0) + alloc.awardedQuantity,
      );
    }

    const products = await this.prisma.comparisonProduct.findMany({
      where: { snapshotId: snapshot.id },
    });

    await this.prisma.$transaction(async (tx) => {
      for (const product of products) {
        const awarded = awardedQtyByItem.get(product.rfqItemId) ?? 0;
        const remaining = Math.max(0, product.quantity - awarded);
        await tx.comparisonProduct.update({
          where: { id: product.id },
          data: { awardedQuantity: awarded, remainingQuantity: remaining },
        });
      }
      await tx.comparisonSnapshot.update({
        where: { id: snapshot.id },
        data: { computedAt: new Date() },
      });
    });
  }

  // -----------------------------------------------------------------------
  // Private helpers
  // -----------------------------------------------------------------------

  /** The owning organization's preferred base currency (ISO 4217). */
  private async getOrgCurrency(orgId: string): Promise<string> {
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { currency: true },
    });
    return org?.currency ?? 'USD';
  }

  /**
   * True when the read-model for an RFQ is missing, belongs to a different org,
   * or was built under a different base currency than the org's current
   * preferred one. Callers (the query/read path) use this to lazily rebuild on
   * the next request instead of eagerly recomputing on every currency change.
   */
  async isSnapshotCurrencyStale(
    rfqId: string,
    organizationId: string,
  ): Promise<boolean> {
    const snapshot = await this.prisma.comparisonSnapshot.findUnique({
      where: { rfqId },
    });
    if (!snapshot) return true;
    if (snapshot.organizationId !== organizationId) return true;
    const currentBase = await this.getOrgCurrency(organizationId);
    return (snapshot.currency ?? 'USD').toUpperCase() !== currentBase;
  }

  /** Live exchange rates relative to baseCurrency, or null when unavailable
   * (network failure / unknown code). A null result makes the converter fall
   * back to a 1:1 ratio — never throws the rebuild. */
  private async loadRates(
    baseCurrency: string,
  ): Promise<Record<string, number> | null> {
    try {
      return await getExchangeRates(baseCurrency);
    } catch {
      this.logger.warn(
        `Exchange rate fetch failed for ${baseCurrency}; comparing at 1:1`,
      );
      return null;
    }
  }

  private computeProduct(
    rfqItem: {
      id: string;
      productName: string;
      quantity: number;
      specifications: string | null;
    },
    allSupplierIds: string[],
    quotationsBySupplier: Map<string, { id: string; items: Array<any> }>,
    supplierNames: Map<string, string>,
    isExternal: Map<string, boolean>,
    awardedQtyByItem: Map<string, number>,
    _sortOrder: number,
    ctx: CurrencyContext,
  ): ComputedProduct {
    const offers: SupplierOffer[] = [];

    for (const supplierId of allSupplierIds) {
      const quotation = quotationsBySupplier.get(supplierId);
      if (!quotation) continue;
      const quotedItem = quotation.items.find(
        (i) => i.rfqItemId === rfqItem.id,
      );
      if (!quotedItem) continue;

      // Normalize the quoted price to the org's preferred currency before any
      // pricing math — the supplier's own currency is kept for provenance.
      const unitPriceBase = ctx.convert(
        quotedItem.unitPrice,
        quotedItem.currency,
      );
      const pricing = calculateEffectivePricing({
        unitPrice: unitPriceBase,
        discountPercent: quotedItem.discountPercent,
        promoQuantity: quotedItem.promoQuantity,
        freeUnits: quotedItem.freeQuantity,
        orderedQty: rfqItem.quantity,
      });

      const computedAvailability = deriveAvailability(
        quotedItem.availableQuantity,
        rfqItem.quantity,
      );

      offers.push({
        supplierId,
        supplierName: supplierNames.get(supplierId) ?? 'Unknown',
        isExternal: isExternal.get(supplierId) ?? false,
        quotationId: quotation.id,
        quotationItemId: quotedItem.id,
        unitPrice: unitPriceBase,
        currency: quotedItem.currency ?? ctx.baseCurrency,
        discountPercent: quotedItem.discountPercent,
        promoQuantity: quotedItem.promoQuantity,
        freeUnits: quotedItem.freeQuantity,
        effectiveUnitCost: pricing.effectiveUnitCost,
        effectiveTotal: pricing.effectiveTotal,
        availability: computedAvailability,
        availableQuantity: quotedItem.availableQuantity,
        expiryDate: quotedItem.expiryDate,
        leadTimeDays: quotedItem.leadTimeDays,
        moq: quotedItem.moq,
        scorePrice: 0,
        scoreAvailability: 0,
        scoreExpiry: 0,
        scoreDiscount: 0,
        scoreFreeQty: 0,
        scoreMoq: 0,
        totalFreeUnits: pricing.totalFreeUnits,
      });
    }

    // Normalize scores within this product group
    const available = offers.filter((o) => o.availability !== 'UNAVAILABLE');
    if (available.length > 0) {
      const minCost = Math.min(...available.map((o) => o.effectiveUnitCost));
      const maxCost = Math.max(...available.map((o) => o.effectiveUnitCost));
      const costRange = maxCost - minCost;

      const expiryDates = available
        .filter((o) => o.expiryDate)
        .map((o) => o.expiryDate!.getTime());
      const minExpiry = expiryDates.length > 0 ? Math.min(...expiryDates) : 0;
      const maxExpiry = expiryDates.length > 0 ? Math.max(...expiryDates) : 0;
      const expRange = maxExpiry - minExpiry;

      for (const offer of offers) {
        if (offer.availability === 'UNAVAILABLE') {
          offer.scorePrice = 0;
          offer.scoreAvailability = 0;
          offer.scoreExpiry = 0;
          continue;
        }
        offer.scorePrice =
          costRange > 0
            ? 1 - (offer.effectiveUnitCost - minCost) / costRange
            : 1;
        offer.scoreAvailability =
          offer.availability === 'FULL'
            ? 1
            : offer.availability === 'PARTIAL'
              ? Math.min((offer.availableQuantity ?? 0) / rfqItem.quantity, 1)
              : 0;
        if (offer.expiryDate && expRange > 0) {
          offer.scoreExpiry =
            (offer.expiryDate.getTime() - minExpiry) / expRange;
        } else if (offer.expiryDate) {
          offer.scoreExpiry = 1;
        } else {
          offer.scoreExpiry = 0.5;
        }
        offer.scoreDiscount =
          offer.discountPercent > 0
            ? Math.min(offer.discountPercent / 100, 1)
            : 0;
        const qty = rfqItem.quantity;
        const freeRatio = qty > 0 ? offer.totalFreeUnits / qty : 0;
        offer.scoreFreeQty = Math.min(freeRatio, 1);
        const moqValues = available
          .filter((o) => o.moq != null && o.moq > 0)
          .map((o) => o.moq!);
        const minMoq = moqValues.length > 0 ? Math.min(...moqValues) : 0;
        const maxMoq = moqValues.length > 0 ? Math.max(...moqValues) : 0;
        const moqRange = maxMoq - minMoq;
        if (offer.moq != null && offer.moq > 0) {
          offer.scoreMoq =
            moqRange > 0 ? 1 - (offer.moq - minMoq) / moqRange : 1;
        } else {
          offer.scoreMoq = 1;
        }
      }
    }

    // Recommendation
    let recommendationSupplierId: string | null = null;
    let recommendationBadge: string | null = null;
    let recommendationReason: string | null = null;
    if (available.length > 1) {
      const best = available.reduce((a, b) => {
        const ca =
          a.scorePrice +
          a.scoreAvailability +
          a.scoreExpiry +
          a.scoreDiscount +
          a.scoreFreeQty +
          a.scoreMoq;
        const cb =
          b.scorePrice +
          b.scoreAvailability +
          b.scoreExpiry +
          b.scoreDiscount +
          b.scoreFreeQty +
          b.scoreMoq;
        if (ca !== cb) return ca > cb ? a : b;
        return a.effectiveUnitCost <= b.effectiveUnitCost ? a : b;
      });
      recommendationSupplierId = best.supplierId;
      recommendationBadge = 'Best Match';
      const parts: string[] = [];
      if (best.effectiveUnitCost > 0)
        parts.push(`${ctx.format(best.effectiveUnitCost)}/unit`);
      if (best.scoreAvailability >= 1) parts.push('in stock');
      else if (best.availability === 'PARTIAL')
        parts.push(
          `${Math.round(((best.availableQuantity ?? 0) / rfqItem.quantity) * 100)}% avail`,
        );
      if (best.expiryDate)
        parts.push(
          `exp ${best.expiryDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`,
        );
      recommendationReason = parts.join(' · ');
    } else if (available.length === 1) {
      const single = available[0];
      recommendationSupplierId = single.supplierId;
      recommendationBadge = 'Only supplier';
      const parts: string[] = [];
      if (single.effectiveUnitCost > 0)
        parts.push(`${ctx.format(single.effectiveUnitCost)}/unit`);
      if (single.availability === 'FULL') parts.push('in stock');
      else if (single.availability === 'PARTIAL')
        parts.push(
          `${Math.round(((single.availableQuantity ?? 0) / rfqItem.quantity) * 100)}% avail`,
        );
      if (single.expiryDate)
        parts.push(
          `exp ${single.expiryDate.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`,
        );
      recommendationReason = parts.join(' · ');
    }

    offers.sort((a, b) => a.effectiveUnitCost - b.effectiveUnitCost);

    const awardedQuantity = awardedQtyByItem.get(rfqItem.id) ?? 0;
    const remainingQuantity = Math.max(0, rfqItem.quantity - awardedQuantity);

    return {
      rfqItemId: rfqItem.id,
      productName: rfqItem.productName,
      quantity: rfqItem.quantity,
      specifications: rfqItem.specifications,
      awardedQuantity,
      remainingQuantity,
      recommendationSupplierId,
      recommendationBadge,
      recommendationReason,
      offers,
    };
  }

  private computeInsights(
    products: ComputedProduct[],
    ctx: CurrencyContext,
  ): Array<{
    type: string;
    supplierId: string;
    supplierName: string;
    metric: string;
    reason: string;
  }> {
    const agg = new Map<string, SupplierAgg>();
    for (const p of products) {
      for (const o of p.offers) {
        if (o.availability === 'UNAVAILABLE') continue;
        const existing = agg.get(o.supplierId) ?? {
          name: o.supplierName,
          totalEffCost: 0,
          productCount: 0,
          availScore: 0,
          expiryScore: 0,
          totalDiscount: 0,
          freeQtyScore: 0,
          moqScore: 0,
        };
        existing.totalEffCost += o.effectiveUnitCost;
        existing.productCount++;
        existing.availScore += o.scoreAvailability;
        existing.expiryScore += o.scoreExpiry;
        existing.totalDiscount += o.discountPercent;
        existing.freeQtyScore += o.scoreFreeQty;
        existing.moqScore += o.scoreMoq;
        agg.set(o.supplierId, existing);
      }
    }

    const entries = [...agg.entries()];
    const insights: Array<{
      type: string;
      supplierId: string;
      supplierName: string;
      metric: string;
      reason: string;
    }> = [];
    if (entries.length === 0) return insights;

    const bestPrice = entries.reduce((a, b) =>
      a[1].totalEffCost / a[1].productCount <
      b[1].totalEffCost / b[1].productCount
        ? a
        : b,
    );
    insights.push({
      type: 'price',
      supplierId: bestPrice[0],
      supplierName: bestPrice[1].name,
      metric: `${ctx.format(bestPrice[1].totalEffCost / bestPrice[1].productCount)} avg/unit`,
      reason: 'Lowest average effective unit cost across all products',
    });

    const bestAvail = entries.reduce((a, b) =>
      a[1].availScore / a[1].productCount > b[1].availScore / b[1].productCount
        ? a
        : b,
    );
    if (bestAvail[1].availScore > 0)
      insights.push({
        type: 'availability',
        supplierId: bestAvail[0],
        supplierName: bestAvail[1].name,
        metric: `${Math.round((bestAvail[1].availScore / bestAvail[1].productCount) * 100)}%`,
        reason: 'Highest fulfillment availability across products',
      });

    const bestExpiry = entries.reduce((a, b) =>
      a[1].expiryScore / a[1].productCount >
      b[1].expiryScore / b[1].productCount
        ? a
        : b,
    );
    if (bestExpiry[1].expiryScore > 0)
      insights.push({
        type: 'expiry',
        supplierId: bestExpiry[0],
        supplierName: bestExpiry[1].name,
        metric: 'Freshest stock',
        reason: 'Longest remaining shelf life across products',
      });

    const bestDiscount = entries.reduce((a, b) =>
      a[1].totalDiscount / a[1].productCount >
      b[1].totalDiscount / b[1].productCount
        ? a
        : b,
    );
    if (bestDiscount[1].totalDiscount > 0)
      insights.push({
        type: 'discount',
        supplierId: bestDiscount[0],
        supplierName: bestDiscount[1].name,
        metric: `${(bestDiscount[1].totalDiscount / bestDiscount[1].productCount).toFixed(1)}% avg`,
        reason: 'Highest average discount percentage across products',
      });

    const bestFreeQty = entries.reduce((a, b) =>
      a[1].freeQtyScore / a[1].productCount >
      b[1].freeQtyScore / b[1].productCount
        ? a
        : b,
    );
    if (bestFreeQty[1].freeQtyScore > 0)
      insights.push({
        type: 'freeQty',
        supplierId: bestFreeQty[0],
        supplierName: bestFreeQty[1].name,
        metric: `${((bestFreeQty[1].freeQtyScore / bestFreeQty[1].productCount) * 100).toFixed(0)}% avg free units ratio`,
        reason: 'Highest average free units ratio across products',
      });

    const bestMoq = entries.reduce((a, b) =>
      a[1].moqScore / a[1].productCount > b[1].moqScore / b[1].productCount
        ? a
        : b,
    );
    if (bestMoq[1].moqScore > 0)
      insights.push({
        type: 'moq',
        supplierId: bestMoq[0],
        supplierName: bestMoq[1].name,
        metric: 'Lowest MOQ',
        reason: 'Lowest average minimum order quantities across products',
      });

    return insights;
  }

  private async persistSnapshot(
    rfqId: string,
    organizationId: string,
    products: ComputedProduct[],
    insights: Array<{
      type: string;
      supplierId: string;
      supplierName: string;
      metric: string;
      reason: string;
    }>,
    totalSuppliers: number,
    baseCurrency: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Upsert snapshot
      const existing = await tx.comparisonSnapshot.findUnique({
        where: { rfqId },
      });
      if (existing) {
        await tx.comparisonOffer.deleteMany({
          where: { product: { snapshotId: existing.id } },
        });
        await tx.comparisonProduct.deleteMany({
          where: { snapshotId: existing.id },
        });
        await tx.comparisonInsight.deleteMany({
          where: { snapshotId: existing.id },
        });
        await tx.comparisonSnapshot.delete({ where: { id: existing.id } });
      }

      const snapshot = await tx.comparisonSnapshot.create({
        data: {
          rfqId,
          organizationId,
          currency: baseCurrency,
          totalProducts: products.length,
          totalSuppliers,
          computedAt: new Date(),
        },
      });

      if (products.length === 0) return;

      await tx.comparisonProduct.createMany({
        data: products.map((p, pi) => ({
          snapshotId: snapshot.id,
          rfqItemId: p.rfqItemId,
          productName: p.productName,
          quantity: p.quantity,
          awardedQuantity: p.awardedQuantity,
          remainingQuantity: p.remainingQuantity,
          specifications: p.specifications,
          recommendationSupplierId: p.recommendationSupplierId,
          recommendationBadge: p.recommendationBadge,
          recommendationReason: p.recommendationReason,
          sortOrder: pi,
        })),
      });

      const dbProducts = await tx.comparisonProduct.findMany({
        where: { snapshotId: snapshot.id },
        orderBy: { sortOrder: 'asc' },
      });

      const offerData: Array<any> = [];
      for (let pi = 0; pi < products.length; pi++) {
        for (let oi = 0; oi < products[pi].offers.length; oi++) {
          const o = products[pi].offers[oi];
          offerData.push({
            productId: dbProducts[pi].id,
            supplierId: o.supplierId,
            supplierName: o.supplierName,
            isExternal: o.isExternal,
            quotationId: o.quotationId,
            quotationItemId: o.quotationItemId,
            unitPrice: o.unitPrice,
            currency: o.currency,
            discountPercent: o.discountPercent,
            promoQuantity: o.promoQuantity,
            freeUnits: o.freeUnits,
            effectiveUnitCost: o.effectiveUnitCost,
            effectiveTotal: o.effectiveTotal,
            availableQuantity: o.availableQuantity,
            expiryDate: o.expiryDate,
            leadTimeDays: o.leadTimeDays,
            moq: o.moq,
            scorePrice: o.scorePrice,
            scoreAvailability: o.scoreAvailability,
            scoreExpiry: o.scoreExpiry,
            scoreDiscount: o.scoreDiscount,
            scoreFreeQty: o.scoreFreeQty,
            scoreMoq: o.scoreMoq,
            sortOrder: oi,
          });
        }
      }

      if (offerData.length > 0) {
        await tx.comparisonOffer.createMany({ data: offerData });
      }

      if (insights.length > 0) {
        await tx.comparisonInsight.createMany({
          data: insights.map((ins, i) => ({
            snapshotId: snapshot.id,
            type: ins.type,
            supplierId: ins.supplierId,
            supplierName: ins.supplierName,
            metric: ins.metric,
            reason: ins.reason,
            sortOrder: i,
          })),
        });
      }
    });
  }
}
