import { Injectable } from '@nestjs/common';
import type { AuditAction, Prisma } from '@db';
import { PrismaService } from '@/prisma/prisma.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import type { Tx } from './types';

/**
 * Append-only audit trail writer. Backed by the `audit_logs` table.
 * All lifecycle-significant actions should be recorded here for compliance.
 */
@Injectable()
export class AuditLogRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsCache: SettingsCacheService,
  ) {}

  /**
   * Query audit log entries for an entity (e.g. "Quotation").
   * Ordered oldest-first so the caller sees a chronological timeline.
   */
  async findByEntity(entity: string, entityId: string, orgId?: string) {
    return this.prisma.auditLog.findMany({
      where: { entity, entityId, ...(orgId && { organizationId: orgId }) },
      include: {
        user: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Paginated variant of `findByEntity`. Returns the page rows plus the
   * total number of matching entries so callers can build pagination meta.
   */
  async findByEntityPage(
    entity: string,
    entityId: string,
    orgId?: string,
    params?: {
      orderBy?: Record<string, 'asc' | 'desc'>;
      skip?: number;
      take?: number;
      search?: string;
    },
  ) {
    const where: Prisma.AuditLogWhereInput = {
      entity,
      entityId,
      ...(orgId && { organizationId: orgId }),
      ...(params?.search
        ? {
            user: {
              OR: [
                { firstName: { contains: params.search, mode: 'insensitive' } },
                { lastName: { contains: params.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: params?.orderBy ?? { createdAt: 'asc' },
        ...(params?.skip !== undefined && { skip: params.skip }),
        ...(params?.take !== undefined && { take: params.take }),
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return [rows, total] as const;
  }

  /**
   * Record a single audit entry. Delegates to a transaction client when
   * provided so the log is committed atomically with the action it describes.
   * Respects the enableAuditLogging platform setting.
   */
  async record(
    entry: {
      action: AuditAction;
      entity: string;
      entityId: string;
      organizationId?: string | null;
      userId: string;
      changes?: Prisma.InputJsonValue;
    },
    tx?: Tx,
  ): Promise<void> {
    // Check if audit logging is enabled
    const settings = await this.settingsCache.getSettings();
    if (!settings.enableAuditLogging) {
      return; // Skip logging when disabled
    }

    const client = tx ?? this.prisma;
    await client.auditLog.create({
      data: {
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        organizationId: entry.organizationId ?? null,
        userId: entry.userId,
        ...(entry.changes !== undefined && { changes: entry.changes }),
      },
    });
  }
}
