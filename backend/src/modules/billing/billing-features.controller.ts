import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BillingFeaturesService } from './billing-features.service';
import { UpdateFeatureDto } from './dto/update-feature.dto';

@ApiTags('admin/billing/features')
@Controller('admin/billing/features')
@Roles('platform_admin', 'platform_owner')
export class BillingFeaturesController {
  constructor(private readonly featuresService: BillingFeaturesService) {}

  @Get()
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List the backend-owned feature registry' })
  list() {
    return this.featuresService.listFeatures();
  }

  @Get(':id')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'Get a feature from the registry' })
  get(@Param('id', ParseCuidPipe) id: string) {
    return this.featuresService.getFeature(id);
  }

  @Patch(':id')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Update feature metadata (key is immutable)' })
  update(
    @Param('id', ParseCuidPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateFeatureDto,
  ) {
    return this.featuresService.updateFeature(id, user, dto);
  }
}
