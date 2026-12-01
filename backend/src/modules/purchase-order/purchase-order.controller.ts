import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { PurchaseOrderService } from './purchase-order.service';
import { ListPurchaseOrderQueryDto } from './dto/list-purchase-order-query.dto';

@ApiTags('purchase-orders')
@Controller('purchase-orders')
@MarketplaceAccess()
export class PurchaseOrderController {
  constructor(private readonly purchaseOrderService: PurchaseOrderService) {}

  /** GET /api/purchase-orders — paginated POs for the logged-in pharmacy org. */
  @Get()
  @RequirePermission('orders.read')
  @ApiOperation({ summary: 'List all purchase orders for the organization' })
  listAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListPurchaseOrderQueryDto,
  ) {
    return this.purchaseOrderService.listAll(user, query);
  }

  /** GET /api/purchase-orders/:id — single PO details. */
  @Get(':id')
  @RequirePermission('orders.read')
  @ApiOperation({ summary: 'Get purchase order by ID' })
  findById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return this.purchaseOrderService.findById(user, id);
  }
}

@ApiTags('purchase-orders')
@Controller('rfqs')
@MarketplaceAccess()
export class PurchaseOrderByRfqController {
  constructor(private readonly purchaseOrderService: PurchaseOrderService) {}

  /** GET /api/rfqs/:rfqId/purchase-orders — POs for a specific RFQ. */
  @Get(':rfqId/purchase-orders')
  @RequirePermission('orders.read')
  @ApiOperation({ summary: 'List purchase orders for a specific RFQ' })
  listForRfq(
    @CurrentUser() user: AuthenticatedUser,
    @Param('rfqId', ParseCuidPipe) rfqId: string,
  ) {
    return this.purchaseOrderService.listForRfq(user, rfqId);
  }
}
