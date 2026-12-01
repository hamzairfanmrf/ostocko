import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { BillingPricingService } from './billing-pricing.service';
import { BillingFeaturesService } from './billing-features.service';

@ApiTags('public/billing')
@Controller('public/billing')
export class PublicBillingController {
  constructor(
    private readonly pricing: BillingPricingService,
    private readonly features: BillingFeaturesService,
  ) {}

  @Public()
  @Get('plans')
  @Header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  @ApiOperation({
    summary: 'List public pricing plans (no auth) — for marketing pages',
  })
  listPublicPlans(@Query('organizationType') organizationType?: string) {
    return this.pricing.listPublicPlans(organizationType);
  }

  @Public()
  @Get('features')
  @Header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  @ApiOperation({
    summary: 'List public feature registry (no auth) — for marketing features',
  })
  listPublicFeatures() {
    return this.features.listFeatures();
  }
}
