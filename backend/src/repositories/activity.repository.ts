import { Injectable } from '@nestjs/common';
import { ActivityAction, ActivityCategory, Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import type { Tx } from './types';

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------

export interface CreateActivityInput {
  category: ActivityCategory;
  action: ActivityAction;
  title: string;
  message: string;
  organizationId: string;
  actorId?: string | null;
  actorName: string;
  data?: Prisma.InputJsonValue;
  entityType?: string | null;
  entityId?: string | null;
}

export interface ListActivitiesFilter {
  skip: number;
  take: number;
  orderBy: Record<string, 'asc' | 'desc'>;
  category?: ActivityCategory;
  action?: ActivityAction;
  search?: string;
  from?: Date;
  to?: Date;
}

const LIST_SELECT = {
  id: true,
  category: true,
  action: true,
  title: true,
  message: true,
  data: true,
  entityType: true,
  entityId: true,
  actorId: true,
  actorName: true,
  organizationId: true,
  createdAt: true,
} as const;

@Injectable()
export class ActivityRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Record one curated activity row. Pass an optional tx to stay atomic. */
  async create(input: CreateActivityInput, tx?: Tx) {
    const client = tx ?? this.prisma;
    return client.activity.create({
      data: {
        category: input.category,
        action: input.action,
        title: input.title,
        message: input.message,
        organizationId: input.organizationId,
        actorId: input.actorId ?? null,
        actorName: input.actorName,
        data: input.data ?? undefined,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
      },
      select: LIST_SELECT,
    });
  }

  /** A page of an organization's activity feed, newest first, with total. */
  async findOrgPage(
    organizationId: string,
    filter: ListActivitiesFilter,
  ): Promise<
    [Array<Prisma.ActivityGetPayload<{ select: typeof LIST_SELECT }>>, number]
  > {
    const where: Prisma.ActivityWhereInput = {
      organizationId,
      ...(filter.category ? { category: filter.category } : {}),
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.from || filter.to
        ? {
            createdAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
      ...(filter.search
        ? {
            OR: [
              { title: { contains: filter.search, mode: 'insensitive' } },
              { message: { contains: filter.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return Promise.all([
      this.prisma.activity.findMany({
        where,
        orderBy: filter.orderBy,
        skip: filter.skip,
        take: filter.take,
        select: LIST_SELECT,
      }),
      this.prisma.activity.count({ where }),
    ]);
  }
}
