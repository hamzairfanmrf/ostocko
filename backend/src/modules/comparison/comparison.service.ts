import { Injectable, Logger } from '@nestjs/common';
import { ComparisonQueryService } from './comparison-query.service';
import type {
  ComparisonProduct,
  ComparisonInsight,
  ComparisonMeta,
  ComparisonRecommendedSupplier,
} from './interfaces/comparison.types';

/**
 * ComparisonService — reads from the pre-computed read-model (snapshot).
 * If no snapshot exists for the RFQ, it is rebuilt on demand.
 */
@Injectable()
export class ComparisonService {
  private readonly logger = new Logger(ComparisonService.name);

  constructor(private readonly queryService: ComparisonQueryService) {}

  async getComparison(
    rfqId: string,
    organizationId: string,
    offset = 0,
    limit = 100,
    all = false,
    priorities?: string[],
  ): Promise<{
    products: ComparisonProduct[];
    insights: ComparisonInsight[];
    meta: ComparisonMeta;
    recommendedSuppliers: ComparisonRecommendedSupplier[];
  }> {
    return this.queryService.getComparison(
      rfqId,
      organizationId,
      offset,
      limit,
      all,
      priorities,
    );
  }
}
