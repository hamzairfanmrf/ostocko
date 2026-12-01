import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('pharmacy')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Get Pharmacy Dashboard stats' })
  getPharmacyStats(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.getPharmacyStats(user);
  }

  @Get('supplier')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Get Supplier Dashboard stats' })
  getSupplierStats(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.getSupplierStats(user);
  }
}
