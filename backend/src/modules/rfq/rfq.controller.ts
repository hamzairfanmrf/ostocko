import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { RequireFeature } from '@/common/decorators/require-feature.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { RfqService } from './rfq.service';
import { CreateRfqDto } from './dto/create-rfq.dto';
import { UpdateRfqDto } from './dto/update-rfq.dto';
import { UpdateRfqMetaDto } from './dto/update-rfq-meta.dto';
import { SendRfqDto } from './dto/send-rfq.dto';
import { ListRfqQueryDto } from './dto/list-rfq-query.dto';
import { CloseRfqDto } from './dto/close-rfq.dto';
import { UpdateCatalogMappingsDto } from './dto/update-catalog-mappings.dto';
import { AddSuppliersDto } from './dto/add-suppliers.dto';

@ApiTags('rfqs')
@Controller('rfqs')
@MarketplaceAccess()
export class RfqController {
  constructor(private readonly rfqService: RfqService) {}

  // ---- pharmacy: create / list -------------------------------------------

  @Post()
  @RequirePermission('rfq.create')
  @RequireFeature('rfq')
  @ApiOperation({ summary: 'Create RFQ' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateRfqDto) {
    return this.rfqService.create(user, dto);
  }

  @Get()
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'List RFQs' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListRfqQueryDto,
  ) {
    return this.rfqService.listOwn(user, query);
  }

  // ---- supplier: invited RFQs --------------------------------------------
  // Declared before ':id' so it is not shadowed by the param route.

  @Get('invited')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'List invited RFQs' })
  listInvited(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListRfqQueryDto,
  ) {
    return this.rfqService.listInvited(user, query);
  }

  // ---- shared detail ------------------------------------------------------

  @Get(':id')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Get RFQ' })
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.rfqService.getById(user, id);
  }

  @Get(':id/invitations')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'List RFQ invitations' })
  getInvitations(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.rfqService.getInvitations(user, id);
  }

  @Get(':id/items')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Paginated line items for an RFQ' })
  listItems(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Query() query: ListRfqQueryDto,
  ) {
    return this.rfqService.listItems(user, id, query);
  }

  @Get(':id/suppliers')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Paginated invited suppliers for an RFQ' })
  listSuppliers(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Query() query: ListRfqQueryDto,
  ) {
    return this.rfqService.listSuppliers(user, id, query);
  }

  // ---- pharmacy: update / lifecycle --------------------------------------

  @Patch(':id/meta')
  @RequirePermission('rfq.update')
  @ApiOperation({
    summary:
      'Update RFQ meta fields (title, description, dates, maxQuotations)',
  })
  updateMeta(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateRfqMetaDto,
  ) {
    return this.rfqService.updateMeta(user, id, dto);
  }

  @Patch(':id')
  @RequirePermission('rfq.update')
  @ApiOperation({ summary: 'Update RFQ' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateRfqDto,
  ) {
    return this.rfqService.updateDraft(user, id, dto);
  }

  @Post(':id/send')
  @RequirePermission('rfq.update')
  @ApiOperation({ summary: 'Send RFQ' })
  send(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: SendRfqDto,
  ) {
    return this.rfqService.send(user, id, dto);
  }

  @Post(':id/cancel')
  @RequirePermission('rfq.update')
  @ApiOperation({ summary: 'Cancel RFQ' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.rfqService.cancel(user, id);
  }

  @Get(':id/external-invitations/:invitationId/mappings')
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary: 'Get catalog mappings for an external supplier invitation',
  })
  getExternalMappings(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Param('invitationId', ParseCuidPipe) invitationId: string,
  ) {
    return this.rfqService.getExternalMappings(user, id, invitationId);
  }

  @Post(':id/suppliers')
  @RequirePermission('rfq.update')
  @ApiOperation({ summary: 'Add suppliers to an existing RFQ' })
  addSuppliers(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: AddSuppliersDto,
  ) {
    return this.rfqService.addSuppliers(user, id, dto);
  }

  @Post(':id/invitations/:invitationId/resend')
  @RequirePermission('rfq.update')
  @ApiOperation({ summary: 'Resend supplier invite email' })
  resendInvite(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Param('invitationId', ParseCuidPipe) invitationId: string,
    @Query('type') type: 'platform' | 'external',
  ) {
    return this.rfqService.resendInvite(user, id, invitationId, type);
  }

  @Put(':id/external-invitations/:invitationId/mappings')
  @RequirePermission('rfq.update')
  @ApiOperation({
    summary: 'Update catalog mappings for an external supplier invitation',
  })
  updateExternalMappings(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Param('invitationId', ParseCuidPipe) invitationId: string,
    @Body() dto: UpdateCatalogMappingsDto,
  ) {
    return this.rfqService.updateExternalMappings(user, id, invitationId, dto);
  }

  @Post(':id/close')
  @RequirePermission('rfq.update')
  @ApiOperation({ summary: 'Close RFQ' })
  close(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: CloseRfqDto,
  ) {
    return this.rfqService.close(user, id, dto);
  }

  @Post(':id/reopen')
  @RequirePermission('rfq.update')
  @ApiOperation({ summary: 'Reopen RFQ' })
  reopen(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.rfqService.reopen(user, id);
  }

  // ---- supplier: respond --------------------------------------------------

  @Post(':id/decline')
  @RequirePermission('rfq.respond')
  @ApiOperation({ summary: 'Decline RFQ' })
  decline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.rfqService.decline(user, id);
  }
}
