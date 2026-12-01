import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { RepositoriesModule } from '@/repositories.module';
import { ComparisonController } from './comparison.controller';
import { ComparisonService } from './comparison.service';
import { ComparisonQueryService } from './comparison-query.service';
import { ComparisonRebuildService } from './comparison-rebuild.service';

@Module({
  imports: [PrismaModule, RepositoriesModule],
  controllers: [ComparisonController],
  providers: [
    ComparisonService,
    ComparisonQueryService,
    ComparisonRebuildService,
  ],
  exports: [ComparisonRebuildService, ComparisonService],
})
export class ComparisonModule {}
