import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import { ActivityService } from './activity.service';
import { ListActivitiesQueryDto } from './dto/list-activities-query.dto';
import {
  ACTIVITY_ACTION_LABELS,
  ACTIVITY_ACTIONS,
  ACTIVITY_CATEGORIES,
  ACTIVITY_CATEGORY_LABELS,
} from './activity.constants';

@ApiTags('activities')
@Controller('activities')
export class ActivityController {
  constructor(private readonly activities: ActivityService) {}

  @Get()
  @RequirePermission('activity.read')
  @ApiOperation({ summary: 'List the organization activity feed' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListActivitiesQueryDto,
  ) {
    const organizationId = user.organizationId;
    if (!organizationId) {
      return toPaginatedResult([], 0, query.page ?? 1, query.limit ?? 20);
    }
    return this.activities.listForOrganization(organizationId, {
      page: query.page ?? 1,
      limit: query.limit ?? 20,
      sortBy: query.sortBy ?? 'createdAt',
      order: query.order ?? 'desc',
      category: query.category,
      action: query.action,
      search: query.search,
      from: query.from,
      to: query.to,
    });
  }

  @Get('meta')
  @RequirePermission('activity.read')
  @ApiOperation({
    summary: 'Activity categories, actions and labels for the feed UI',
  })
  meta() {
    return {
      categories: ACTIVITY_CATEGORIES.map((category) => ({
        value: category,
        label: ACTIVITY_CATEGORY_LABELS[category],
      })),
      actions: ACTIVITY_ACTIONS.map((action) => ({
        value: action,
        label: ACTIVITY_ACTION_LABELS[action],
      })),
    };
  }
}
