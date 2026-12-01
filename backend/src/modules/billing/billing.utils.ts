import { AuditAction } from '@db';
import type { Prisma } from '@db';
import { AuditLogRepository } from '@/repositories';

/**
 * Records a platform-scoped billing audit entry. Billing entities do not
 * belong to an organization, so `organizationId` is null (the AuditLog
 * model allows this for platform-scoped events).
 */
export function recordBillingAudit(
  auditRepo: AuditLogRepository,
  actor: { id: string },
  action: AuditAction,
  entity: string,
  entityId: string,
  changes?: Record<string, unknown>,
): Promise<void> {
  return auditRepo.record({
    action,
    entity,
    entityId,
    organizationId: null,
    userId: actor.id,
    changes: changes as Prisma.InputJsonValue,
  });
}
