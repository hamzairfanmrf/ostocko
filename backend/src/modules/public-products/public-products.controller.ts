import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { PublicProductsService } from './public-products.service';

@ApiTags('public/products')
@Controller('public/products')
export class PublicProductsController {
  constructor(private readonly service: PublicProductsService) {}

  @Public()
  @Get('top')
  @Header('Cache-Control', 'public, max-age=300, stale-while-revalidate=600')
  @ApiOperation({
    summary: 'List top 10 selling products (public, cached, no auth)',
  })
  getTop(@Query('limit') limit?: string) {
    const parsed = Number.parseInt(limit ?? '10', 10);
    const safe = Number.isFinite(parsed)
      ? Math.min(Math.max(parsed, 1), 20)
      : 10;
    return this.service.getTopProducts(safe);
  }
}
