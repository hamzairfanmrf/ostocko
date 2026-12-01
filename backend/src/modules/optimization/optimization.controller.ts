import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { OptimizationService } from './optimization.service';
import { OptimizationQueryDto } from './dto/optimization-query.dto';

@ApiTags('optimization')
@Controller('optimization')
@MarketplaceAccess()
export class OptimizationController {
  constructor(private readonly optimizationService: OptimizationService) {}

  @Get()
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary: 'Get AI-powered optimization insights for all active RFQs',
  })
  getOptimization(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: OptimizationQueryDto,
  ) {
    return this.optimizationService.getOptimization(user, query);
  }
}

@ApiTags('optimization')
@Controller('rfqs')
@MarketplaceAccess()
export class OptimizationRfqController {
  constructor(private readonly optimizationService: OptimizationService) {}

  @Get(':id/optimization')
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary: 'Get AI-powered optimization insights for a specific RFQ',
  })
  getOptimizationForRfq(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.optimizationService.getOptimizationForRfq(user, id);
  }
}
