import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { AdminSubscriptionsService } from './admin-subscriptions.service';
import { GrantSubscriptionDto } from './dto/grant-subscription.dto';
import { CancelSubscriptionDto } from './dto/cancel-subscription.dto';
import { ChangePlanDto } from './dto/change-plan.dto';
import { RenewSubscriptionDto } from './dto/renew-subscription.dto';
import { ResetSubscriptionUsageDto } from './dto/reset-subscription-usage.dto';

/**
 * Admin subscription management (Phase 3.3) — write operations for any
 * organization's subscription. Read routes stay in AdminController; this
 * controller owns the mutations, all gated behind `subscriptions.manage`.
 */
@ApiTags('admin')
@Controller('admin/subscriptions')
@Roles('platform_admin', 'platform_owner')
export class AdminSubscriptionsController {
  constructor(private readonly subscriptions: AdminSubscriptionsService) {}

  @Post('grant')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({ summary: 'Grant a plan directly to an organization' })
  grant(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: GrantSubscriptionDto,
  ) {
    return this.subscriptions.grant(user, dto);
  }

  @Get('pending-intents')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({ summary: 'List pending checkout intents for reconciliation' })
  listPendingIntents() {
    return this.subscriptions.listPendingIntents();
  }

  @Post('intents/:id/reconcile')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({
    summary: 'Resolve a stuck pending checkout against the provider',
  })
  reconcileIntent(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.subscriptions.reconcileIntent(user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({ summary: 'Cancel a subscription' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.subscriptions.cancel(user, id, dto);
  }

  @Post(':id/pause')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({ summary: 'Pause a subscription' })
  pause(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.subscriptions.pause(user, id);
  }

  @Post(':id/resume')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({ summary: 'Resume a paused subscription' })
  resume(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.subscriptions.resume(user, id);
  }

  @Post(':id/change-plan')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({ summary: 'Change a subscription plan' })
  changePlan(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: ChangePlanDto,
  ) {
    return this.subscriptions.changePlan(user, id, dto);
  }

  @Post(':id/renew')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({ summary: 'Renew/extend a manual subscription period' })
  renew(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: RenewSubscriptionDto,
  ) {
    return this.subscriptions.renew(user, id, dto);
  }

  @Post(':id/reset-usage')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({ summary: 'Reset usage counters for limit-tracked features' })
  resetUsage(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: ResetSubscriptionUsageDto,
  ) {
    return this.subscriptions.resetUsage(user, id, dto);
  }

  @Post(':id/reconcile')
  @RequirePermission('subscriptions.manage')
  @ApiOperation({
    summary: 'Reconcile a provider subscription against the provider',
  })
  reconcile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.subscriptions.reconcile(user, id);
  }
}
