import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { requireOrgId } from '@/common/helpers/org.helpers';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { AdvisorService } from './advisor.service';

@ApiTags('comparison')
@Controller()
@MarketplaceAccess()
export class AdvisorController {
  constructor(private readonly advisor: AdvisorService) {}

  @Get('advisor/status')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Whether the AI purchasing advisor is configured' })
  status() {
    return { available: this.advisor.isAvailable() };
  }

  @Post('rfqs/:id/comparison/advisor')
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary:
      'AI purchasing advice for an RFQ comparison (explains the recommendation engine output)',
  })
  @ApiQuery({ name: 'locale', required: false, enum: ['en', 'fr'] })
  summarize(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Query('locale') locale?: string,
  ) {
    return this.advisor.summarize(id, requireOrgId(user), locale ?? 'en');
  }
}
