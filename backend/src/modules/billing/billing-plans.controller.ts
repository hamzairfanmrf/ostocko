import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BillingPlansService } from './billing-plans.service';
import { BillingProviderSyncService } from './billing-provider-sync.service';
import { ListPlansQueryDto } from './dto/list-plans-query.dto';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { SyncPlanDto } from './dto/sync-plan.dto';

@ApiTags('admin/billing/plans')
@Controller('admin/billing/plans')
@Roles('platform_admin', 'platform_owner')
export class BillingPlansController {
  constructor(
    private readonly plansService: BillingPlansService,
    private readonly syncService: BillingProviderSyncService,
  ) {}

  @Get()
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List plans (filter, paginate, sort)' })
  list(@Query() query: ListPlansQueryDto) {
    return this.plansService.list(query);
  }

  @Get(':id')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'Get a plan with its prices' })
  get(@Param('id', ParseCuidPipe) id: string) {
    return this.plansService.get(id);
  }

  @Post()
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Create a plan' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePlanDto) {
    return this.plansService.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Update a plan' })
  update(
    @Param('id', ParseCuidPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePlanDto,
  ) {
    return this.plansService.update(id, user, dto);
  }

  @Post(':id/sync')
  @RequirePermission('billing.update')
  @ApiOperation({
    summary: 'Sync a plan (product + prices) to a billing provider',
  })
  syncPlan(@Param('id', ParseCuidPipe) id: string, @Body() dto: SyncPlanDto) {
    return this.syncService.syncPlan(id, dto.providerId);
  }
}
