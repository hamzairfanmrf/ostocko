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
import { BillingPlanPricesService } from './billing-plan-prices.service';
import { BillingProviderSyncService } from './billing-provider-sync.service';
import { CreatePlanPriceDto } from './dto/create-plan-price.dto';
import { UpdatePlanPriceDto } from './dto/update-plan-price.dto';

@ApiTags('admin/billing/plans/prices')
@Controller('admin/billing/plans')
@Roles('platform_admin', 'platform_owner')
export class BillingPlanPricesController {
  constructor(
    private readonly pricesService: BillingPlanPricesService,
    private readonly syncService: BillingProviderSyncService,
  ) {}

  @Get(':planId/prices')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List the prices of a plan' })
  list(@Param('planId', ParseCuidPipe) planId: string) {
    return this.pricesService.list(planId);
  }

  @Post(':planId/prices')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Add a price to a plan' })
  create(
    @Param('planId', ParseCuidPipe) planId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePlanPriceDto,
  ) {
    return this.pricesService.create(planId, user, dto);
  }

  @Patch(':planId/prices/:priceId')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Update a plan price' })
  update(
    @Param('planId', ParseCuidPipe) planId: string,
    @Param('priceId', ParseCuidPipe) priceId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePlanPriceDto,
  ) {
    return this.pricesService.update(planId, priceId, user, dto);
  }

  @Delete(':planId/prices/:priceId')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Archive a plan price (soft)' })
  archive(
    @Param('planId', ParseCuidPipe) planId: string,
    @Param('priceId', ParseCuidPipe) priceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.pricesService.archive(planId, priceId, user);
  }

  @Post(':planId/prices/:priceId/sync')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Sync a single plan price to its billing provider' })
  syncPrice(@Param('priceId', ParseCuidPipe) priceId: string) {
    return this.syncService.syncPlanPrice(priceId);
  }
}
