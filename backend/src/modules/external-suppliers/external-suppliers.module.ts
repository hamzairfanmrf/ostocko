import { Module } from '@nestjs/common';
import { ExternalSuppliersController } from './external-suppliers.controller';
import { ExternalSuppliersService } from './external-suppliers.service';

@Module({
  controllers: [ExternalSuppliersController],
  providers: [ExternalSuppliersService],
})
export class ExternalSuppliersModule {}
