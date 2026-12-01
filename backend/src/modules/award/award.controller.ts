import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { RequireFeature } from '@/common/decorators/require-feature.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { AwardService } from './award.service';
import { AwardReadService } from './award-read.service';
import { CreateAwardDto } from './dto/create-award.dto';

/** Pharmacy-facing RFQ award endpoints. */
@ApiTags('awards')
@Controller('rfqs')
@MarketplaceAccess()
export class AwardController {
  constructor(
    private readonly awardService: AwardService,
    private readonly awardReadService: AwardReadService,
  ) {}

  @Post(':id/awards')
  @RequirePermission('award.create')
  @RequireFeature('rfq')
  @ApiOperation({ summary: 'Create award allocations' })
  award(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: CreateAwardDto,
  ) {
    return this.awardService.award(user, id, dto);
  }

  @Get(':id/awards')
  @RequirePermission('award.read')
  @ApiOperation({ summary: 'List RFQ awards' })
  listForRfq(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.awardService.listForRfq(user, id);
  }

  @Get(':id/procurement-summary')
  @RequirePermission('award.read')
  @ApiOperation({ summary: 'RFQ procurement outcome summary' })
  procurementSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.awardReadService.procurementSummary(user, id);
  }
}
