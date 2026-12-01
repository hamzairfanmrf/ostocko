import { Injectable, Logger } from '@nestjs/common';
import { RfqStatus } from '@db';
import { raise } from '@/common/errors/app-errors';
import { PrismaService } from '@/prisma/prisma.service';
import { QuotationRepository, RfqRepository } from '@/repositories';
import { requireOrgId, assertPharmacy } from '@/common/helpers/org.helpers';
import { deriveAvailability } from '@/common/helpers/availability.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

interface SupplierOption {
  id: string;
  name: string;
  logo: string;
  unitPrice: number;
  bonusUnits?: number;
  moq?: number;
  leadTimeDays?: number;
  expiryDate?: string | null;
  marginPercent?: number;
  deliveryTime: string;
  aiScore: number;
  status: 'Best Deal' | 'Recommended' | 'Good' | 'Fair';
}

interface SupplierComparison {
  productName: string;
  productId: string;
  suppliers: SupplierOption[];
}

interface OptimizationInsight {
  icon: string;
  title: string;
  description: string;
  impact: 'high' | 'medium' | 'low';
  impactLabel: string;
  iconColor: string;
}

interface OptimizationStats {
  estimatedSavings: { value: number; change: string; trend: 'up' | 'down' };
  optimizedOrders: { value: number; change: string; trend: 'up' | 'down' };
  activeSupplierOffers: { value: number; change: string; trend: 'up' | 'down' };
  marginIncrease: { value: string; change: string; trend: 'up' | 'down' };
}

export interface OptimizationData {
  stats: OptimizationStats;
  insights: OptimizationInsight[];
  suppliers: SupplierComparison[];
  summary: {
    totalUnits: number;
    supplierCount: number;
    estimatedSavings: number;
    deliveryEstimate: string;
    marginImpact: string;
    aiConfidence: number;
  };
}

@Injectable()
export class OptimizationService {
  private readonly logger = new Logger(OptimizationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly quotationRepo: QuotationRepository,
    private readonly rfqRepo: RfqRepository,
  ) {}

  /**
   * Get optimization data for all active RFQs
   */
  async getOptimization(
    user: AuthenticatedUser,
    filters?: {
      category?: string;
      suppliers?: string;
      bestDealsOnly?: boolean;
      sortBy?: string;
    },
  ): Promise<OptimizationData> {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    // Get all active RFQs for the organization
    const rfqs = await this.prisma.rfq.findMany({
      where: {
        organizationId: orgId,
        status: {
          in: [RfqStatus.SENT, RfqStatus.IN_REVIEW],
        },
      },
      include: {
        items: true,
      },
    });

    if (rfqs.length === 0) {
      return this.getEmptyOptimization();
    }

    // Get quotations for all RFQs
    const quotationsData = await Promise.all(
      rfqs.map(async (rfq) => {
        const quotations = await this.quotationRepo.findForRfq(rfq.id);
        return { rfq, quotations };
      }),
    );

    // Build supplier comparisons
    const supplierComparisons: SupplierComparison[] = [];
    const insights: OptimizationInsight[] = [];
    let totalSavings = 0;
    let totalUnits = 0;
    const supplierSet = new Set<string>();

    for (const { rfq, quotations } of quotationsData) {
      for (const item of rfq.items) {
        const supplierOptions: SupplierOption[] = [];

        for (const quotation of quotations) {
          const qItem = quotation.items.find((i) => i.rfqItemId === item.id);
          if (
            !qItem ||
            deriveAvailability(qItem.availableQuantity, item.quantity) ===
              'UNAVAILABLE'
          )
            continue;

          const supplierName =
            quotation.organization?.name ??
            quotation.externalSupplier?.name ??
            'Unknown';
          supplierSet.add(supplierName);

          const unitPrice =
            typeof qItem.unitPrice === 'number'
              ? qItem.unitPrice
              : qItem.unitPrice.toNumber();
          const discountPercent = qItem.discountPercent
            ? typeof qItem.discountPercent === 'number'
              ? qItem.discountPercent
              : qItem.discountPercent.toNumber()
            : 0;
          const effectivePrice = unitPrice * (1 - discountPercent / 100);

          let totalFree = 0;
          const promoQty = qItem.promoQuantity ?? 0;
          const freeQty = qItem.freeQuantity ?? 0;
          if (promoQty > 0 && freeQty > 0) {
            totalFree = Math.floor(item.quantity / promoQty) * freeQty;
          } else if (freeQty > 0) {
            totalFree = freeQty;
          }
          const effectiveQty = Math.max(0, item.quantity - totalFree);
          const effectiveTotal = effectivePrice * effectiveQty;
          const effectiveUnitCost =
            Math.round((effectiveTotal / item.quantity) * 10000) / 10000;

          const marginPercent = discountPercent;
          const leadTimeDays = qItem.leadTimeDays ?? 5;
          const deliveryTime = `${leadTimeDays}-${leadTimeDays + 2} days`;

          // Calculate AI score based on multiple factors
          const aiScore = this.calculateAiScore({
            price: effectiveUnitCost,
            availability: deriveAvailability(
              qItem.availableQuantity,
              item.quantity,
            ),
            leadTime: leadTimeDays,
            bonusUnits: totalFree,
            moq: qItem.moq,
          });

          supplierOptions.push({
            id: quotation.id,
            name: supplierName,
            logo: supplierName.charAt(0),
            unitPrice,
            bonusUnits: totalFree > 0 ? totalFree : undefined,
            moq: qItem.moq ?? undefined,
            leadTimeDays: qItem.leadTimeDays ?? undefined,
            expiryDate: qItem.expiryDate?.toISOString() ?? undefined,
            marginPercent,
            deliveryTime,
            aiScore,
            status: this.getSupplierStatus(aiScore),
          });
        }

        // Sort suppliers by AI score
        supplierOptions.sort((a, b) => b.aiScore - a.aiScore);

        if (supplierOptions.length > 0) {
          supplierComparisons.push({
            productName: item.productName,
            productId: item.id,
            suppliers: supplierOptions,
          });

          totalUnits += item.quantity;

          // Calculate savings (difference between best and worst effective unit cost)
          if (supplierOptions.length > 1) {
            const costs = supplierOptions
              .filter((s) => s.bonusUnits !== undefined)
              .map((s) => s.unitPrice * (1 - (s.marginPercent ?? 0) / 100));
            const allCosts =
              costs.length > 0
                ? costs
                : supplierOptions.map((s) => s.unitPrice);
            const bestCost = Math.min(...allCosts);
            const worstCost = Math.max(...allCosts);
            totalSavings += (worstCost - bestCost) * item.quantity;
          }

          // Generate insights
          insights.push(...this.generateInsights(item, supplierOptions));
        }
      }
    }

    // Apply filters
    let filteredComparisons = supplierComparisons;
    if (filters?.bestDealsOnly) {
      filteredComparisons = filteredComparisons.filter(
        (c) => c.suppliers[0]?.status === 'Best Deal',
      );
    }

    // Sort
    if (filters?.sortBy === 'price') {
      filteredComparisons.sort(
        (a, b) => a.suppliers[0].unitPrice - b.suppliers[0].unitPrice,
      );
    }

    return {
      stats: this.calculateStats(
        totalSavings,
        supplierComparisons.length,
        supplierSet.size,
      ),
      insights: insights.slice(0, 4), // Top 4 insights
      suppliers: filteredComparisons,
      summary: {
        totalUnits,
        supplierCount: supplierSet.size,
        estimatedSavings: totalSavings,
        deliveryEstimate: '2-5 days',
        marginImpact: '+18%',
        aiConfidence: 96,
      },
    };
  }

  /**
   * Get optimization data for a specific RFQ
   */
  async getOptimizationForRfq(
    user: AuthenticatedUser,
    rfqId: string,
  ): Promise<OptimizationData> {
    assertPharmacy(user);
    const orgId = requireOrgId(user);

    const rfq = await this.rfqRepo.findByIdInOrg(rfqId, orgId);
    if (!rfq) raise('RFQ_NOT_FOUND');

    const quotations = await this.quotationRepo.findForRfq(rfqId);

    if (quotations.length === 0) {
      return this.getEmptyOptimization();
    }

    const supplierComparisons: SupplierComparison[] = [];
    const insights: OptimizationInsight[] = [];
    let totalSavings = 0;
    let totalUnits = 0;
    const supplierSet = new Set<string>();

    for (const item of rfq.items) {
      const supplierOptions: SupplierOption[] = [];

      for (const quotation of quotations) {
        const qItem = quotation.items.find((i) => i.rfqItemId === item.id);
        if (
          !qItem ||
          deriveAvailability(qItem.availableQuantity, item.quantity) ===
            'UNAVAILABLE'
        )
          continue;

        const supplierName =
          quotation.organization?.name ??
          quotation.externalSupplier?.name ??
          'Unknown';
        supplierSet.add(supplierName);

        const unitPrice =
          typeof qItem.unitPrice === 'number'
            ? qItem.unitPrice
            : qItem.unitPrice.toNumber();
        const discountPercent = qItem.discountPercent
          ? typeof qItem.discountPercent === 'number'
            ? qItem.discountPercent
            : qItem.discountPercent.toNumber()
          : 0;
        const effectivePrice = unitPrice * (1 - discountPercent / 100);

        let totalFree = 0;
        const promoQty = qItem.promoQuantity ?? 0;
        const freeQty = qItem.freeQuantity ?? 0;
        if (promoQty > 0 && freeQty > 0) {
          totalFree = Math.floor(item.quantity / promoQty) * freeQty;
        } else if (freeQty > 0) {
          totalFree = freeQty;
        }
        const effectiveQty = Math.max(0, item.quantity - totalFree);
        const effectiveTotal = effectivePrice * effectiveQty;
        const effectiveUnitCost =
          Math.round((effectiveTotal / item.quantity) * 10000) / 10000;

        const marginPercent = discountPercent;
        const leadTimeDays = qItem.leadTimeDays ?? 5;
        const deliveryTime = `${leadTimeDays}-${leadTimeDays + 2} days`;

        const aiScore = this.calculateAiScore({
          price: effectiveUnitCost,
          availability: deriveAvailability(
            qItem.availableQuantity,
            item.quantity,
          ),
          leadTime: leadTimeDays,
          bonusUnits: totalFree,
          moq: qItem.moq,
        });

        supplierOptions.push({
          id: quotation.id,
          name: supplierName,
          logo: supplierName.charAt(0),
          unitPrice,
          bonusUnits: totalFree > 0 ? totalFree : undefined,
          moq: qItem.moq ?? undefined,
          leadTimeDays: qItem.leadTimeDays ?? undefined,
          expiryDate: qItem.expiryDate?.toISOString() ?? undefined,
          marginPercent,
          deliveryTime,
          aiScore,
          status: this.getSupplierStatus(aiScore),
        });
      }

      supplierOptions.sort((a, b) => b.aiScore - a.aiScore);

      if (supplierOptions.length > 0) {
        supplierComparisons.push({
          productName: item.productName,
          productId: item.id,
          suppliers: supplierOptions,
        });

        totalUnits += item.quantity;

        if (supplierOptions.length > 1) {
          const costs = supplierOptions
            .filter((s) => s.bonusUnits !== undefined)
            .map((s) => s.unitPrice * (1 - (s.marginPercent ?? 0) / 100));
          const allCosts =
            costs.length > 0 ? costs : supplierOptions.map((s) => s.unitPrice);
          const bestCost = Math.min(...allCosts);
          const worstCost = Math.max(...allCosts);
          totalSavings += (worstCost - bestCost) * item.quantity;
        }

        insights.push(...this.generateInsights(item, supplierOptions));
      }
    }

    return {
      stats: this.calculateStats(
        totalSavings,
        supplierComparisons.length,
        supplierSet.size,
      ),
      insights: insights.slice(0, 4),
      suppliers: supplierComparisons,
      summary: {
        totalUnits,
        supplierCount: supplierSet.size,
        estimatedSavings: totalSavings,
        deliveryEstimate: '2-5 days',
        marginImpact: '+18%',
        aiConfidence: 96,
      },
    };
  }

  private calculateAiScore(params: {
    price: number;
    availability: string;
    leadTime: number;
    bonusUnits: number;
    moq: number | null;
  }): number {
    let score = 70; // Base score

    // Price factor (lower is better, max +15 points)
    if (params.price < 0.05) score += 15;
    else if (params.price < 0.08) score += 10;
    else if (params.price < 0.12) score += 5;

    // Availability factor (+10 for full, +5 for partial)
    if (params.availability === 'FULL') score += 10;
    else if (params.availability === 'PARTIAL') score += 5;

    // Lead time factor (faster is better, max +10 points)
    if (params.leadTime <= 3) score += 10;
    else if (params.leadTime <= 5) score += 5;

    // Bonus units factor (max +5 points)
    if (params.bonusUnits > 20) score += 5;
    else if (params.bonusUnits > 10) score += 3;
    else if (params.bonusUnits > 0) score += 1;

    // MOQ factor (lower is better)
    if (params.moq && params.moq < 100) score += 3;
    else if (params.moq && params.moq > 300) score -= 5;

    return Math.min(100, Math.max(0, score));
  }

  private getSupplierStatus(
    aiScore: number,
  ): 'Best Deal' | 'Recommended' | 'Good' | 'Fair' {
    if (aiScore >= 95) return 'Best Deal';
    if (aiScore >= 85) return 'Recommended';
    if (aiScore >= 75) return 'Good';
    return 'Fair';
  }

  private generateInsights(
    item: { productName: string; quantity: number },
    suppliers: SupplierOption[],
  ): OptimizationInsight[] {
    const insights: OptimizationInsight[] = [];

    // Bonus units insight
    const maxBonusSupplier = suppliers.reduce((prev, current) =>
      (current.bonusUnits ?? 0) > (prev.bonusUnits ?? 0) ? current : prev,
    );

    if (maxBonusSupplier.bonusUnits && maxBonusSupplier.bonusUnits > 0) {
      insights.push({
        icon: 'Gift',
        title: `Buying ${item.quantity} units of ${item.productName} from ${maxBonusSupplier.name} unlocks +${maxBonusSupplier.bonusUnits} bonus units`,
        description: '',
        impact: 'high',
        impactLabel: 'High Impact',
        iconColor: 'bg-[var(--color-success)]',
      });
    }

    // Expiry risk insight
    const now = new Date();
    const sixMonthsFromNow = new Date(now.setMonth(now.getMonth() + 6));

    for (const supplier of suppliers) {
      if (supplier.expiryDate) {
        const expiryDate = new Date(supplier.expiryDate);
        if (expiryDate < sixMonthsFromNow) {
          const daysUntilExpiry = Math.ceil(
            (expiryDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24),
          );
          insights.push({
            icon: 'AlertTriangle',
            title: `Expiry risk detected for ${item.productName} batch expiring in ${daysUntilExpiry} days`,
            description: `From ${supplier.name}`,
            impact: 'medium',
            impactLabel: 'Action Required',
            iconColor: 'bg-[var(--color-warning)]',
          });
          break;
        }
      }
    }

    // Margin improvement insight
    if (suppliers.length > 1 && suppliers[0].marginPercent) {
      const bestMargin = suppliers[0].marginPercent;
      if (bestMargin > 15) {
        insights.push({
          icon: 'TrendingUp',
          title: `Switching supplier for ${item.productName} can improve margin by ${bestMargin}%`,
          description: `To ${suppliers[0].name}`,
          impact: 'medium',
          impactLabel: 'Medium Impact',
          iconColor: 'bg-primary',
        });
      }
    }

    return insights;
  }

  private calculateStats(
    savings: number,
    orderCount: number,
    supplierCount: number,
  ): OptimizationStats {
    return {
      estimatedSavings: {
        value: Math.round(savings),
        change: '+12.6% vs last optimization',
        trend: 'up',
      },
      optimizedOrders: {
        value: orderCount,
        change: '+8.3% vs last month',
        trend: 'up',
      },
      activeSupplierOffers: {
        value: supplierCount,
        change: '+9.1% vs last month',
        trend: 'up',
      },
      marginIncrease: {
        value: '+18%',
        change: '+6.2% vs last month',
        trend: 'up',
      },
    };
  }

  private getEmptyOptimization(): OptimizationData {
    return {
      stats: {
        estimatedSavings: {
          value: 0,
          change: 'No data available',
          trend: 'up',
        },
        optimizedOrders: { value: 0, change: 'No data available', trend: 'up' },
        activeSupplierOffers: {
          value: 0,
          change: 'No data available',
          trend: 'up',
        },
        marginIncrease: {
          value: '0%',
          change: 'No data available',
          trend: 'up',
        },
      },
      insights: [],
      suppliers: [],
      summary: {
        totalUnits: 0,
        supplierCount: 0,
        estimatedSavings: 0,
        deliveryEstimate: 'N/A',
        marginImpact: '0%',
        aiConfidence: 0,
      },
    };
  }
}
