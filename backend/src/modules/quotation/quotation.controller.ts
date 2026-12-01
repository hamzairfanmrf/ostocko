import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { RequireFeature } from '@/common/decorators/require-feature.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { QuotationService } from './quotation.service';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { UpdateQuotationDto } from './dto/update-quotation.dto';
import { ListQuotationQueryDto } from './dto/list-quotation-query.dto';

@ApiTags('quotations')
@Controller('quotations')
@MarketplaceAccess()
export class QuotationController {
  constructor(private readonly quotationService: QuotationService) {}

  // ---- supplier: draft management -----------------------------------------

  @Post()
  @RequirePermission('quotation.create')
  @RequireFeature('quotation')
  @ApiOperation({ summary: 'Save quotation draft' })
  saveDraft(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateQuotationDto,
  ) {
    return this.quotationService.saveDraft(user, dto);
  }

  @Patch(':id')
  @RequirePermission('quotation.create')
  @ApiOperation({ summary: 'Update quotation draft' })
  updateDraft(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: UpdateQuotationDto,
  ) {
    return this.quotationService.updateDraft(user, id, dto);
  }

  // ---- supplier: workflow actions -----------------------------------------

  @Post(':id/send')
  @RequirePermission('quotation.create')
  @ApiOperation({ summary: 'Send quotation (DRAFT → SUBMITTED)' })
  send(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.send(user, id);
  }

  @Post(':id/revise')
  @RequirePermission('quotation.create')
  @ApiOperation({
    summary: 'Revise quotation — create new DRAFT v+1 from SUBMITTED',
  })
  revise(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.revise(user, id);
  }

  @Post(':id/cancel')
  @RequirePermission('quotation.create')
  @ApiOperation({ summary: 'Cancel quotation' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.cancel(user, id);
  }

  // ---- shared -------------------------------------------------------------

  @Get()
  @RequirePermission('quotation.read')
  @ApiOperation({ summary: 'List own quotations' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListQuotationQueryDto,
  ) {
    return this.quotationService.listOwn(user, query);
  }

  @Get(':id')
  @RequirePermission('quotation.read')
  @ApiOperation({ summary: 'Get quotation' })
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.getById(user, id);
  }

  @Get(':id/history')
  @RequirePermission('quotation.read')
  @ApiOperation({
    summary:
      'Version history for a quotation (all versions for this supplier+RFQ)',
  })
  getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.getQuotationHistory(user, id);
  }
}

@ApiTags('quotations')
@Controller('rfqs')
@MarketplaceAccess()
export class QuotationRfqController {
  constructor(private readonly quotationService: QuotationService) {}

  @Get(':id/quotations')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Paginated RFQ quotations' })
  listForRfq(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Query() query: ListQuotationQueryDto,
  ) {
    return this.quotationService.listForRfq(user, id, query);
  }

  @Get(':id/quotations/history')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Full version history with audit trail for an RFQ' })
  listHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.listHistoryForRfq(user, id);
  }
}

@ApiTags('quotations')
@Controller('quotations')
@MarketplaceAccess()
export class QuotationReviewController {
  constructor(private readonly quotationService: QuotationService) {}

  // ---- pharmacy: review actions -------------------------------------------

  @Post(':id/review')
  @RequirePermission('quotation.create')
  @ApiOperation({
    summary: 'Start reviewing quotation (SUBMITTED → IN_REVIEW)',
  })
  startReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.startReview(user, id);
  }

  @Post(':id/approve')
  @RequirePermission('quotation.create')
  @ApiOperation({ summary: 'Approve quotation (IN_REVIEW → APPROVED)' })
  approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.approve(user, id);
  }

  @Post(':id/reject')
  @RequirePermission('quotation.create')
  @ApiOperation({ summary: 'Reject quotation (IN_REVIEW → REJECTED)' })
  reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.quotationService.reject(user, id);
  }
}
