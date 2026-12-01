import { Injectable } from '@nestjs/common';
import { ComparisonService } from '@/modules/comparison/comparison.service';
import { AiGatewayChatService } from '@/modules/ai/ai-gateway-chat.service';

export interface AdvisorSummary {
  available: boolean;
  summary: string | null;
  generatedAt: string;
}

const MAX_PRODUCTS_IN_PROMPT = 60;

/**
 * Natural-language purchasing advice on top of the deterministic
 * recommendation engine. The engine decides; the AI only explains the
 * decision in the user's language and points out trade-offs.
 */
@Injectable()
export class AdvisorService {
  constructor(
    private readonly comparison: ComparisonService,
    private readonly ai: AiGatewayChatService,
  ) {}

  isAvailable(): boolean {
    return this.ai.isConfigured();
  }

  async summarize(
    rfqId: string,
    organizationId: string,
    locale: string,
  ): Promise<AdvisorSummary> {
    const generatedAt = new Date().toISOString();
    if (!this.ai.isConfigured()) {
      return { available: false, summary: null, generatedAt };
    }

    // Tenant-scoped (throws RFQ_NOT_FOUND for other organizations' RFQs).
    const data = await this.comparison.getComparison(
      rfqId,
      organizationId,
      0,
      MAX_PRODUCTS_IN_PROMPT,
      false,
    );

    const compact = data.products.map((p) => ({
      product: p.productName,
      needed: p.remainingQuantity,
      recommended: p.recommendation
        ? {
            score: p.recommendation.score,
            reasons: p.recommendation.reasonCodes,
            warnings: p.recommendation.warnings,
            savingsVsAveragePercent: p.recommendation.savingsVsAveragePercent,
            buy: p.recommendation.allocations?.map((a) => ({
              supplier: a.supplierName,
              qty: a.quantity,
              unitCost: a.effectiveUnitCost,
            })),
          }
        : null,
      offers: p.suppliers.map((o) => ({
        supplier: o.supplierName,
        unitCost: o.effectiveUnitCost,
        availability: o.availability,
        availableQty: o.availableQuantity,
        expiry: o.expiryDate?.slice(0, 10) ?? null,
        leadTimeDays: o.leadTimeDays,
      })),
    }));

    const summary = await this.ai.chat(
      this.ai.slug('ADVISOR_PROMPT_SLUG', 'ostocko-quotation-advisor'),
      {
        locale: locale === 'fr' ? 'French' : 'English',
        currency: data.products[0]?.suppliers[0]?.currency ?? '',
        comparison_json: JSON.stringify(compact),
      },
      900,
    );
    return { available: true, summary, generatedAt };
  }
}
