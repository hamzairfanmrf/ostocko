import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { requireOrgId } from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { ComparisonService } from './comparison.service';

@ApiTags('comparison')
@Controller('rfqs')
@MarketplaceAccess()
export class ComparisonController {
  constructor(private readonly comparisonService: ComparisonService) {}

  @Get(':id/comparison')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Get pre-computed comparison matrix for an RFQ' })
  @ApiQuery({ name: 'offset', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({
    name: 'all',
    required: false,
    type: Boolean,
    description: 'Skip pagination, return all products',
  })
  @ApiQuery({
    name: 'priorities',
    required: false,
    type: String,
    description:
      'Comma-separated factors that earn tags (price,availability,expiry,discount,freeQty,moq). Tags and recommendations only reflect these factors; omit for all.',
  })
  getComparison(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
    @Query('all') all?: string,
    @Query('priorities') priorities?: string,
  ) {
    const orgId = requireOrgId(user);
    return this.comparisonService.getComparison(
      id,
      orgId,
      offset ? parseInt(offset, 10) : 0,
      limit ? parseInt(limit, 10) : 100,
      all === 'true',
      priorities
        ? priorities
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean)
        : undefined,
    );
  }
}
