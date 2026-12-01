import { Module } from '@nestjs/common';
import {
  PurchaseOrderController,
  PurchaseOrderByRfqController,
} from './purchase-order.controller';
import { PurchaseOrderService } from './purchase-order.service';

@Module({
  controllers: [PurchaseOrderController, PurchaseOrderByRfqController],
  providers: [PurchaseOrderService],
  exports: [PurchaseOrderService],
})
export class PurchaseOrderModule {}
