import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { CreateQuotationDto } from '@/modules/quotation/dto/create-quotation.dto';
import { UpdateQuotationDto } from '@/modules/quotation/dto/update-quotation.dto';
import { PortalService } from './portal.service';

@ApiTags('portal')
@Public()
@Controller('public/portal')
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  @Get(':token')
  @ApiOperation({ summary: 'Get portal data (RFQ + invitation) by token' })
  getPortalData(@Param('token') token: string) {
    return this.portalService.getPortalData(token);
  }

  @Post(':token/quotations')
  @ApiOperation({ summary: 'Save quotation draft via portal token' })
  saveDraft(@Param('token') token: string, @Body() dto: CreateQuotationDto) {
    return this.portalService.saveDraft(token, dto);
  }

  @Patch(':token/quotations/:quotationId')
  @ApiOperation({ summary: 'Update quotation draft via portal token' })
  updateDraft(
    @Param('token') token: string,
    @Param('quotationId') quotationId: string,
    @Body() dto: UpdateQuotationDto,
  ) {
    return this.portalService.updateDraft(token, quotationId, dto);
  }

  @Post(':token/quotations/:quotationId/send')
  @ApiOperation({
    summary: 'Submit quotation (DRAFT → SUBMITTED) via portal token',
  })
  submit(
    @Param('token') token: string,
    @Param('quotationId') quotationId: string,
  ) {
    return this.portalService.submit(token, quotationId);
  }

  @Post(':token/quotations/:quotationId/revise')
  @ApiOperation({
    summary:
      'Revise submitted quotation — create new DRAFT v+1 via portal token',
  })
  revise(
    @Param('token') token: string,
    @Param('quotationId') quotationId: string,
  ) {
    return this.portalService.revise(token, quotationId);
  }

  @Get(':token/quotations')
  @ApiOperation({ summary: 'Get my quotation by portal token' })
  getMyQuotation(@Param('token') token: string) {
    return this.portalService.getMyQuotation(token);
  }

  @Post(':token/decline')
  @ApiOperation({ summary: 'Decline the RFQ invitation via portal token' })
  decline(@Param('token') token: string, @Body() body: { reason?: string }) {
    return this.portalService.decline(token, body.reason);
  }
}
