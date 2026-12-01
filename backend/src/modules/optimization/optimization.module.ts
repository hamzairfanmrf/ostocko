import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { OptimizationService } from './optimization.service';
import {
  OptimizationController,
  OptimizationRfqController,
} from './optimization.controller';

@Module({
  imports: [PrismaModule],
  controllers: [OptimizationController, OptimizationRfqController],
  providers: [OptimizationService],
  exports: [OptimizationService],
})
export class OptimizationModule {}
