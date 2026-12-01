import { Body, Controller, Param, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { MarketplaceAccess } from '@/common/decorators/marketplace-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { AwardOutcomeService } from './award-outcome.service';
import { RecordOutcomeDto } from './dto/record-outcome.dto';

/** Outcome recording endpoint for individual award allocations. */
@ApiTags('awards')
@Controller('awards')
@MarketplaceAccess()
export class AwardOutcomeController {
  constructor(private readonly awardOutcomeService: AwardOutcomeService) {}

  @Patch(':id/outcome')
  @RequirePermission('award.outcome')
  @ApiOperation({ summary: 'Record procurement outcome' })
  recordOutcome(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
    @Body() dto: RecordOutcomeDto,
  ) {
    return this.awardOutcomeService.recordOutcome(user, id, dto);
  }
}
