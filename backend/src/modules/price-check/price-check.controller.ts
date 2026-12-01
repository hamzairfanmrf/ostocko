import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import { PaginationQueryDto } from '@/common/dto/pagination.dto';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import type { MulterFile } from '@/modules/uploads/storage/storage.interface';
import { PriceCheckService } from './price-check.service';
import { CreatePriceCheckDto } from './dto/create-price-check.dto';
import { CreateRfqFromPriceCheckDto } from './dto/create-rfq-from-price-check.dto';

@ApiTags('price-checks')
@Controller('price-checks')
@MarketplaceAccess()
export class PriceCheckController {
  constructor(private readonly service: PriceCheckService) {}

  @Post()
  @RequirePermission('rfq.create')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 15 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data', 'application/json')
  @ApiOperation({
    summary:
      'Upload an order / invoice (spreadsheet, PDF or photo) or paste a list, and compare each line with supplier prices',
  })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePriceCheckDto,
    @UploadedFile() file?: MulterFile,
  ) {
    return this.service.create(user, dto, file);
  }

  @Get()
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: "List the pharmacy's price checks" })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.service.list(user, query);
  }

  @Get('capabilities')
  @RequirePermission('rfq.read')
  @ApiOperation({
    summary:
      'Which kinds of file can be read right now (scans and photos need the OCR service)',
  })
  capabilities() {
    return this.service.capabilities();
  }

  @Get(':id')
  @RequirePermission('rfq.read')
  @ApiOperation({ summary: 'Price check with line-by-line offers' })
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.getById(user, id);
  }

  @Post(':id/rfq')
  @RequirePermission('rfq.create')
  @ApiOperation({
    summary:
      'Create a draft RFQ from the lines of a price check, addressed to the suppliers that list them',
  })
  createRfq(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: CreateRfqFromPriceCheckDto,
  ) {
    return this.service.createRfq(user, id, dto.includeUnmatched ?? false);
  }

  @Delete(':id')
  @RequirePermission('rfq.create')
  @ApiOperation({ summary: 'Delete a price check' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.service.remove(user, id);
  }
}
