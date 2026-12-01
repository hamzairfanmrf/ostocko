import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { AuditLogRepository } from './audit-log.repository';

describe('AuditLogRepository', () => {
  let repo: AuditLogRepository;
  let prisma: {
    auditLog: {
      findMany: jest.Mock;
      create: jest.Mock;
      count: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let settingsCache: { getSettings: jest.Mock };

  beforeEach(async () => {
    prisma = {
      auditLog: {
        findMany: jest.fn(),
        create: jest.fn(),
        count: jest.fn(),
      },
      $transaction: jest.fn((queries: Promise<unknown>[]) =>
        Promise.all(queries),
      ),
    };
    settingsCache = {
      getSettings: jest.fn().mockResolvedValue({ enableAuditLogging: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuditLogRepository,
        { provide: PrismaService, useValue: prisma },
        { provide: SettingsCacheService, useValue: settingsCache },
      ],
    }).compile();

    repo = module.get(AuditLogRepository);
  });

  describe('findByEntity', () => {
    it('returns audit logs for entity', async () => {
      const logs = [{ id: 'a1', action: 'CREATE' }];
      prisma.auditLog.findMany.mockResolvedValue(logs);
      const result = await repo.findByEntity('Rfq', 'rfq1', 'org1');
      expect(result).toEqual(logs);
      expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
        where: { entity: 'Rfq', entityId: 'rfq1', organizationId: 'org1' },
        include: {
          user: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'asc' },
      });
    });

    it('filters by org when provided', async () => {
      await repo.findByEntity('Rfq', 'rfq1', 'org1');
      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ organizationId: 'org1' }),
        }),
      );
    });
  });

  describe('findByEntityPage', () => {
    it('returns the page rows and total count', async () => {
      const logs = [{ id: 'a1', action: 'CREATE' }];
      prisma.auditLog.findMany.mockResolvedValue(logs);
      prisma.auditLog.count.mockResolvedValue(12);

      const result = await repo.findByEntityPage('Rfq', 'rfq1', 'org1', {
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 5,
      });

      expect(result).toEqual([logs, 12]);
      expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
        where: { entity: 'Rfq', entityId: 'rfq1', organizationId: 'org1' },
        include: {
          user: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 5,
      });
      expect(prisma.auditLog.count).toHaveBeenCalledWith({
        where: { entity: 'Rfq', entityId: 'rfq1', organizationId: 'org1' },
      });
    });
  });

  describe('record', () => {
    const entry = {
      action: 'CREATE' as any,
      entity: 'Rfq',
      entityId: 'rfq1',
      organizationId: 'org1',
      userId: 'u1',
    };

    it('records an audit entry when logging is enabled', async () => {
      await repo.record(entry);
      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: {
          action: 'CREATE',
          entity: 'Rfq',
          entityId: 'rfq1',
          organizationId: 'org1',
          userId: 'u1',
        },
      });
    });

    it('skips recording when audit logging is disabled', async () => {
      settingsCache.getSettings.mockResolvedValue({
        enableAuditLogging: false,
      });
      await repo.record(entry);
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });

    it('includes changes when provided', async () => {
      await repo.record({ ...entry, changes: { field: 'old' } });
      expect(prisma.auditLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ changes: { field: 'old' } }),
      });
    });

    it('uses transaction client when provided', async () => {
      const tx = {
        auditLog: { create: jest.fn().mockResolvedValue(undefined) },
      };
      await repo.record(entry, tx as any);
      expect(tx.auditLog.create).toHaveBeenCalled();
      expect(prisma.auditLog.create).not.toHaveBeenCalled();
    });
  });
});
