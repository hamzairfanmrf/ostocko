import { Module } from '@nestjs/common';
import { PublicProductsService } from './public-products.service';
import { PublicProductsController } from './public-products.controller';

@Module({
  providers: [PublicProductsService],
  controllers: [PublicProductsController],
})
export class PublicProductsModule {}
