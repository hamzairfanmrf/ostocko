import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BillingFeaturesService } from './billing-features.service';
import { UpdatePlanFeaturesDto } from './dto/update-plan-features.dto';

@ApiTags('admin/billing/plans/features')
@Controller('admin/billing/plans')
@Roles('platform_admin', 'platform_owner')
export class BillingPlanFeaturesController {
  constructor(private readonly featuresService: BillingFeaturesService) {}

  @Get(':planId/features')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List the configured features of a plan' })
  list(@Param('planId', ParseCuidPipe) planId: string) {
    return this.featuresService.listPlanFeatures(planId);
  }

  @Put(':planId/features')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Bulk replace the features of a plan' })
  replace(
    @Param('planId', ParseCuidPipe) planId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePlanFeaturesDto,
  ) {
    return this.featuresService.replacePlanFeatures(planId, user, dto);
  }
}
