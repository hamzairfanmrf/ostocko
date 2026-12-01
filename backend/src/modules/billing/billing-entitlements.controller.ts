import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { requireOrgId } from '@/common/helpers/org.helpers';
import { BillingEntitlementsService } from './billing-entitlements.service';
import { BillingPaywallService } from './billing-paywall.service';
import type { PaywallIntent } from './billing-paywall.service';

/**
 * Entitlements API (Phase 4).
 *
 * Frontend-facing endpoints for checking feature access and usage.
 * The UI calls these to decide:
 * - Whether to show "Create" buttons or upgrade prompts
 * - Whether to lock pagination beyond the first page
 * - What usage indicators to display (e.g., "3 / 10 RFQs")
 */
@ApiTags('billing/entitlements')
@Controller('billing/entitlements')
export class BillingEntitlementsController {
  constructor(
    private readonly entitlements: BillingEntitlementsService,
    private readonly paywall: BillingPaywallService,
  ) {}

  /**
   * Check a single feature's entitlement status.
   * GET /billing/entitlements/check?feature=rfq
   */
  @Get('check')
  async checkFeature(
    @CurrentUser() user: AuthenticatedUser,
    @Query('feature') featureKey: string,
  ) {
    const organizationId = requireOrgId(user);
    return this.entitlements.checkFeature(organizationId, featureKey);
  }

  /**
   * Rich paywall context for a feature + screen intent.
   * GET /billing/entitlements/context?feature=rfq&intent=create
   * GET /billing/entitlements/context?feature=rfq&intent=list
   * GET /billing/entitlements/context?feature=quotation&intent=detail&resourceId=<rfqId>
   *
   * Returns real usage/limit numbers and computed teasers the UI renders in
   * the upgrade modal (e.g. "unlock to see 15 quotations, 2 matching your
   * exact requirements").
   */
  @Get('context')
  @ApiOperation({ summary: 'Get rich paywall/upsell context for a feature' })
  @ApiQuery({ name: 'feature', required: true, type: String })
  @ApiQuery({
    name: 'intent',
    required: true,
    enum: ['create', 'list', 'detail'],
  })
  @ApiQuery({ name: 'resourceId', required: false, type: String })
  async getContext(
    @CurrentUser() user: AuthenticatedUser,
    @Query('feature') featureKey: string,
    @Query('intent') intent: PaywallIntent,
    @Query('resourceId') resourceId?: string,
  ) {
    const organizationId = requireOrgId(user);
    return this.paywall.getContext(
      organizationId,
      featureKey,
      intent,
      resourceId,
    );
  }

  /**
   * Batch check multiple features.
   * GET /billing/entitlements/check-batch?features=rfq,quotation,purchase_orders
   */
  @Get('check-batch')
  async checkFeatures(
    @CurrentUser() user: AuthenticatedUser,
    @Query('features') featuresParam: string,
  ) {
    const organizationId = requireOrgId(user);
    const featureKeys = featuresParam.split(',').map((k) => k.trim());
    return this.entitlements.checkFeatures(organizationId, featureKeys);
  }

  /**
   * Get usage summary for all features in the current plan.
   * GET /billing/entitlements/usage
   */
  @Get('usage')
  async getUsage(@CurrentUser() user: AuthenticatedUser) {
    const organizationId = requireOrgId(user);
    return this.entitlements.getUsageSummary(organizationId);
  }
}
