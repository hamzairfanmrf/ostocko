import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { SavingsService } from './savings.service';

@ApiTags('savings')
@Controller('savings')
@MarketplaceAccess()
export class SavingsController {
  constructor(private readonly service: SavingsService) {}

  @Get('report')
  @RequirePermission('award.read')
  @ApiOperation({
    summary:
      'Savings report: what the pharmacy paid on awarded lines versus the quotes it received, plus price-check potential',
  })
  @ApiQuery({ name: 'from', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'to', required: false, description: 'YYYY-MM-DD' })
  report(
    @CurrentUser() user: AuthenticatedUser,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.report(user, from, to);
  }
}
