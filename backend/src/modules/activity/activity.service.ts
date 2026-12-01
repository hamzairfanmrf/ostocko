import { Injectable, Logger } from '@nestjs/common';
import { ActivityAction, ActivityCategory, Prisma } from '@db';
import { ActivityRepository } from '@/repositories';
import type { Tx } from '@/repositories/types';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';
import { toPaginatedResult } from '@/common/types/paginated-response.type';
import { ACTIVITY_ALLOWED_SORT } from './activity.constants';

export interface RecordActivityInput {
  category: ActivityCategory;
  action: ActivityAction;
  title: string;
  message: string;
  organizationId: string;
  /** The user who performed the event. Omit for scheduler/system events. */
  actor?: AuthenticatedUser | null;
  /** Fallback display name when no authenticated actor is available. */
  actorName?: string;
  data?: Prisma.InputJsonValue;
  entityType?: string;
  entityId?: string;
}

export interface ListActivitiesQuery {
  page: number;
  limit: number;
  sortBy: string;
  order: 'asc' | 'desc';
  category?: ActivityCategory;
  action?: ActivityAction;
  search?: string;
  from?: string;
  to?: string;
}

function displayName(user: AuthenticatedUser): string {
  const full = `${user.firstName} ${user.lastName}`.trim();
  return full.length > 0 ? full : user.email;
}

@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(private readonly activityRepo: ActivityRepository) {}

  /**
   * Record one curated activity row. Failures are logged, never thrown — an
   * activity write must not break the business operation that triggered it.
   */
  async record(input: RecordActivityInput, tx?: Tx): Promise<void> {
    try {
      await this.activityRepo.create(
        {
          category: input.category,
          action: input.action,
          title: input.title,
          message: input.message,
          organizationId: input.organizationId,
          actorId: input.actor?.id ?? null,
          actorName: input.actor
            ? displayName(input.actor)
            : (input.actorName ?? 'System'),
          data: input.data,
          entityType: input.entityType,
          entityId: input.entityId,
        },
        tx,
      );
    } catch (error) {
      this.logger.error(
        `Failed to record activity [${input.category}/${input.action}] for org ${input.organizationId}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /** Paginated org-scoped feed, newest first, with the shared filters. */
  async listForOrganization(
    organizationId: string,
    query: ListActivitiesQuery,
  ) {
    const { skip, take, orderBy, page, limit } = this.buildPaging(query);
    const [rows, total] = await this.activityRepo.findOrgPage(organizationId, {
      skip,
      take,
      orderBy,
      category: query.category,
      action: query.action,
      search: query.search,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });
    return toPaginatedResult(rows, total, page, limit);
  }

  private buildPaging(query: ListActivitiesQuery) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const sort = ACTIVITY_ALLOWED_SORT.has(query.sortBy)
      ? query.sortBy
      : 'createdAt';
    const order = query.order ?? 'desc';
    return {
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { [sort]: order },
      page,
      limit,
    };
  }
}
