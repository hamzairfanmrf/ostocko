import { Module } from '@nestjs/common';
import { AiModule } from '@/modules/ai/ai.module';
import { ComparisonModule } from '@/modules/comparison/comparison.module';
import { AdvisorController } from './advisor.controller';
import { AdvisorService } from './advisor.service';

@Module({
  imports: [AiModule, ComparisonModule],
  controllers: [AdvisorController],
  providers: [AdvisorService],
})
export class AdvisorModule {}
