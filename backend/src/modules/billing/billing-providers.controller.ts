import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '@/common/decorators/roles.decorator';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { BillingProvidersService } from './billing-providers.service';
import { BillingProviderEventsService } from './billing-provider-events.service';
import { ProviderRegistryService } from './providers/provider-registry.service';
import { UpdateProviderDto } from './dto/update-provider.dto';

@ApiTags('admin/billing/providers')
@Controller('admin/billing/providers')
@Roles('platform_admin', 'platform_owner')
export class BillingProvidersController {
  constructor(
    private readonly providersService: BillingProvidersService,
    private readonly eventsService: BillingProviderEventsService,
    private readonly registry: ProviderRegistryService,
  ) {}

  @Get()
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List billing providers' })
  list() {
    return this.providersService.list();
  }

  @Get('keys')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List supported provider keys' })
  keys() {
    return this.registry.knownKeys();
  }

  @Get('app-mode')
  @RequirePermission('billing.read')
  @ApiOperation({
    summary:
      'Get the global billing app mode and the provider it selects (sandbox vs live)',
  })
  appMode() {
    return this.providersService.getAppModeStatus();
  }

  @Get(':id')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'Get a billing provider' })
  get(@Param('id', ParseCuidPipe) id: string) {
    return this.providersService.get(id);
  }

  @Get(':id/events')
  @RequirePermission('billing.read')
  @ApiOperation({ summary: 'List recent provider webhook events' })
  events(@Param('id', ParseCuidPipe) id: string) {
    return this.eventsService.listEvents(id);
  }

  @Patch(':id')
  @RequirePermission('billing.update')
  @ApiOperation({ summary: 'Update a billing provider' })
  update(
    @Param('id', ParseCuidPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProviderDto,
  ) {
    return this.providersService.update(id, user, dto);
  }
}
