import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BillingTrialsService } from './billing-trials.service';
import { CreatePlanTrialDto } from './dto/create-plan-trial.dto';
import { UpdatePlanTrialDto } from './dto/update-plan-trial.dto';

@ApiTags('admin/billing/plans/trials')
@Controller('admin/billing/plans')
@Roles('platform_admin', 'platform_owner')
export class BillingPlanTrialsController {
  constructor(private readonly trialsService: BillingTrialsService) {}

  @Get(':planId/trials')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List the trial definitions of a plan' })
  list(@Param('planId', ParseCuidPipe) planId: string) {
    return this.trialsService.list(planId);
  }

  @Post(':planId/trials')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Add a trial definition to a plan' })
  create(
    @Param('planId', ParseCuidPipe) planId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePlanTrialDto,
  ) {
    return this.trialsService.create(planId, user, dto);
  }

  @Patch(':planId/trials/:trialId')
  @RequirePermission('billing.update')
  @ApiOperation({
    summary: 'Update a trial definition (incl. activate/deactivate)',
  })
  update(
    @Param('planId', ParseCuidPipe) planId: string,
    @Param('trialId', ParseCuidPipe) trialId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePlanTrialDto,
  ) {
    return this.trialsService.update(planId, trialId, user, dto);
  }

  @Delete(':planId/trials/:trialId')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Deactivate a trial definition (soft)' })
  deactivate(
    @Param('planId', ParseCuidPipe) planId: string,
    @Param('trialId', ParseCuidPipe) trialId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.trialsService.deactivate(planId, trialId, user);
  }
}
