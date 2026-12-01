import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '@db';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { requireOrgId } from '@/common/helpers/org.helpers';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';
import { buildPaginationParams } from '@/common/helpers/pagination.helpers';
import { BillingPricingService } from './billing-pricing.service';
import { BillingSubscriptionsService } from './billing-subscriptions.service';
import { CreateCheckoutDto } from './dto/create-checkout.dto';
import { PreviewSubscriptionChangeDto } from './dto/preview-subscription-change.dto';
import { ChangePlanDto } from './dto/change-plan.dto';
import { CancelSubscriptionDto } from './dto/cancel-subscription.dto';
import { ResumeSubscriptionDto } from './dto/resume-subscription.dto';

const ALLOWED_HISTORY_SORTS = new Set(['occurredAt', 'createdAt', 'amount']);

@ApiTags('organizations/billing')
@Controller('organizations/billing')
export class OrganizationBillingController {
  constructor(
    private readonly pricing: BillingPricingService,
    private readonly subscriptions: BillingSubscriptionsService,
  ) {}

  @Get('plans')
  @RequirePermission('billing.subscription.read')
  @ApiOperation({ summary: 'List plans available to the current organization' })
  listPlans(@CurrentUser() user: User) {
    return this.pricing.listAvailablePlansForOrg(requireOrgId(user));
  }

  @Get('subscription')
  @RequirePermission('billing.subscription.read')
  @ApiOperation({ summary: 'Get the current organization subscription' })
  getSubscription(@CurrentUser() user: User) {
    return this.subscriptions.getCurrentSubscription(requireOrgId(user));
  }

  @Get('subscription/latest')
  @RequirePermission('billing.subscription.read')
  @ApiOperation({
    summary:
      'Get the latest organization subscription regardless of status (incl. cancelled)',
  })
  getLatestSubscription(@CurrentUser() user: User) {
    return this.subscriptions.getLatestSubscription(requireOrgId(user));
  }

  @Get('status')
  @RequirePermission('billing.subscription.read')
  @ApiOperation({
    summary:
      'Get the organization billing status (subscription + subscription requirement)',
  })
  getStatus(@CurrentUser() user: User) {
    return this.subscriptions.getBillingStatus(requireOrgId(user));
  }

  @Post('checkout')
  @RequirePermission('billing.subscription.create')
  @ApiOperation({ summary: 'Create a hosted checkout for a plan price' })
  createCheckout(@CurrentUser() user: User, @Body() dto: CreateCheckoutDto) {
    return this.subscriptions.createCheckout(user, dto);
  }

  @Post('checkout/abandon')
  @RequirePermission('billing.subscription.cancel')
  @ApiOperation({
    summary:
      'Abandon the in-flight checkout claim so the organization is unblocked',
  })
  abandonCheckout(@CurrentUser() user: User) {
    return this.subscriptions.abandonCheckout(requireOrgId(user));
  }

  @Get('subscription/history')
  @RequirePermission('billing.subscription.read')
  @ApiOperation({
    summary:
      'Get the organization subscription lifecycle history (paginated, searchable)',
  })
  async getHistory(
    @CurrentUser() user: User,
    @Query() query: PaginationQueryDto,
  ) {
    const params = buildPaginationParams(
      query,
      ALLOWED_HISTORY_SORTS,
      'occurredAt',
    );
    return this.subscriptions.getSubscriptionHistory(
      requireOrgId(user),
      params,
      query.search,
    );
  }

  @Get('subscription/scheduled-changes')
  @RequirePermission('billing.subscription.read')
  @ApiOperation({
    summary: 'Get pending scheduled changes for the organization subscription',
  })
  getScheduledChanges(@CurrentUser() user: User) {
    return this.subscriptions.getScheduledChanges(requireOrgId(user));
  }

  @Post('subscription/preview-change')
  @RequirePermission('billing.subscription.update')
  @ApiOperation({
    summary: 'Preview a plan change (proration) for the current subscription',
  })
  previewChange(
    @CurrentUser() user: User,
    @Body() dto: PreviewSubscriptionChangeDto,
  ) {
    return this.subscriptions.previewChange(user, dto);
  }

  @Post('subscription/change-plan')
  @RequirePermission('billing.subscription.update')
  @ApiOperation({
    summary: 'Change the current subscription plan (prorated immediately)',
  })
  changePlan(@CurrentUser() user: User, @Body() dto: ChangePlanDto) {
    return this.subscriptions.changePlan(user, dto);
  }

  @Post('subscription/cancel')
  @RequirePermission('billing.subscription.cancel')
  @ApiOperation({ summary: 'Cancel the current organization subscription' })
  cancelSubscription(
    @CurrentUser() user: User,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.subscriptions.cancelSubscription(user, dto);
  }

  @Post('subscription/resume')
  @RequirePermission('billing.subscription.update')
  @ApiOperation({
    summary: 'Resume a paused or pending-cancellation subscription',
  })
  resumeSubscription(
    @CurrentUser() user: User,
    @Body() dto: ResumeSubscriptionDto,
  ) {
    return this.subscriptions.resumeSubscription(user, dto);
  }
}
