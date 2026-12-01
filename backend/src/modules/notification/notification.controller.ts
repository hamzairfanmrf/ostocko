import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Query,
  Sse,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermission } from '@/common/decorators/permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ParseCuidPipe } from '@/common/pipes/parse-cuid.pipe';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { buildPaginationParams } from '@/common/helpers/pagination.helpers';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import { NotificationService } from './notification.service';
import { ListNotificationQueryDto } from './dto/list-notification-query.dto';
import { UpdateEmailPreferencesDto } from './dto/update-email-preferences.dto';
import { NOTIFICATION_CATEGORY } from '@/modules/activity/activity.constants';

const ALLOWED_SORT = new Set(['createdAt']);

@ApiTags('notifications')
@Controller('notifications')
export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  @Get()
  @RequirePermission('notification.read')
  @ApiOperation({ summary: 'List my notifications' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationQueryDto,
  ) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_SORT,
    );
    const [rows, total] = await this.notifications.listForUser(
      user.id,
      {
        type: query.type,
        isRead: query.isRead,
        search: query.search,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: query.dateField,
        orderBy,
      },
      skip,
      take,
    );
    // Derive the shared category so the notifications and activity feeds
    // expose the same taxonomy (see activity.constants.ts).
    const withCategory = rows.map((row) => ({
      ...row,
      category: NOTIFICATION_CATEGORY[row.type] ?? null,
    }));
    return toPaginatedResult(withCategory, total, page, limit);
  }

  @Get('unread-count')
  @RequirePermission('notification.read')
  @ApiOperation({ summary: 'Count my unread notifications' })
  async unreadCount(@CurrentUser() user: AuthenticatedUser) {
    return { unread: await this.notifications.unreadCount(user.id) };
  }

  @Patch('read-all')
  @RequirePermission('notification.update')
  @ApiOperation({ summary: 'Mark all my notifications as read' })
  async markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return { updated: await this.notifications.markAllRead(user.id) };
  }

  @Get('preferences')
  @RequirePermission('notification.read')
  @ApiOperation({ summary: 'Get my email preferences per notification type' })
  async getEmailPreferences(@CurrentUser() user: AuthenticatedUser) {
    return {
      preferences: await this.notifications.getEmailPreferences(user.id),
    };
  }

  @Patch('preferences')
  @RequirePermission('notification.update')
  @ApiOperation({
    summary: 'Update my email preferences per notification type',
  })
  async updateEmailPreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateEmailPreferencesDto,
  ) {
    await this.notifications.updateEmailPreferences(user.id, dto.preferences);
    return { ok: true };
  }

  /** Server-sent event stream: fires on notification create / read changes. */
  @Sse('stream')
  @RequirePermission('notification.read')
  @ApiOperation({ summary: 'Subscribe to realtime notification events (SSE)' })
  stream(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.streamForUser(user.id);
  }

  @Patch(':id/read')
  @RequirePermission('notification.update')
  @ApiOperation({ summary: 'Mark one notification as read' })
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseCuidPipe) id: string,
  ) {
    return { updated: await this.notifications.markRead(id, user.id) };
  }
}
