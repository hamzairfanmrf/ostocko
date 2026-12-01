import { Module } from '@nestjs/common';
import { SupplierProductsController } from './supplier-products.controller';
import { SupplierProductsService } from './supplier-products.service';
import { BillingModule } from '@/modules/billing/billing.module';
import { UploadsModule } from '@/modules/uploads/uploads.module';

@Module({
  imports: [BillingModule, UploadsModule],
  controllers: [SupplierProductsController],
  providers: [SupplierProductsService],
  exports: [SupplierProductsService],
})
export class SupplierProductsModule {}
