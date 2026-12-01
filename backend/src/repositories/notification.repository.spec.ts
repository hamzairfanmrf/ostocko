import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { NotificationRepository } from './notification.repository';

describe('NotificationRepository', () => {
  let repo: NotificationRepository;
  let prisma: {
    notification: {
      create: jest.Mock;
      createManyAndReturn: jest.Mock;
      updateMany: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      notification: {
        create: jest.fn(),
        createManyAndReturn: jest.fn(),
        updateMany: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        findFirst: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(NotificationRepository);
  });

  describe('create', () => {
    it('creates a notification', async () => {
      const data = {
        type: 'RFQ_INVITATION' as any,
        channel: 'IN_APP' as any,
        title: 'New RFQ',
        message: 'You are invited',
        organizationId: 'org1',
        userId: 'u1',
      };
      prisma.notification.create.mockResolvedValue({ id: 'n1', ...data });
      await expect(repo.create(data)).resolves.toEqual({ id: 'n1', ...data });
    });
  });

  describe('createForUsers', () => {
    it('fans out to multiple users', async () => {
      const base = {
        type: 'RFQ_INVITATION' as any,
        channel: 'IN_APP' as any,
        title: 'New RFQ',
        message: 'You are invited',
        organizationId: 'org1',
      };
      prisma.notification.createManyAndReturn.mockResolvedValue([
        { id: 'n1', userId: 'u1' },
      ]);
      const result = await repo.createForUsers(['u1', 'u2'], base);
      expect(result).toEqual([{ id: 'n1', userId: 'u1' }]);
    });
  });

  describe('markEmailSent', () => {
    it('skips when no ids', async () => {
      await repo.markEmailSent([], new Date());
      expect(prisma.notification.updateMany).not.toHaveBeenCalled();
    });

    it('updates emailSent flags', async () => {
      const when = new Date();
      await repo.markEmailSent(['n1', 'n2'], when);
      expect(prisma.notification.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['n1', 'n2'] } },
        data: { emailSent: true, emailSentAt: when },
      });
    });
  });

  describe('findForUserPage', () => {
    it('returns paginated notifications', async () => {
      prisma.notification.findMany.mockResolvedValue([{ id: 'n1' }]);
      prisma.notification.count.mockResolvedValue(1);
      const [rows, total] = await repo.findForUserPage(
        'u1',
        { orderBy: { createdAt: 'desc' } },
        { skip: 0, take: 10 },
      );
      expect(rows).toEqual([{ id: 'n1' }]);
      expect(total).toBe(1);
    });
  });

  describe('countUnread', () => {
    it('returns unread count', async () => {
      prisma.notification.count.mockResolvedValue(5);
      await expect(repo.countUnread('u1')).resolves.toBe(5);
    });
  });

  describe('markRead', () => {
    it('marks single notification read', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 1 });
      await expect(repo.markRead('n1', 'u1')).resolves.toBe(1);
    });
  });

  describe('markAllRead', () => {
    it('marks all notifications read for user', async () => {
      prisma.notification.updateMany.mockResolvedValue({ count: 3 });
      await expect(repo.markAllRead('u1')).resolves.toBe(3);
    });
  });

  describe('findPendingAggregatable', () => {
    it('returns pending email notifications', async () => {
      const rows = [{ id: 'n1', user: { email: 'a@b.com' } }];
      prisma.notification.findMany.mockResolvedValue(rows);
      await expect(repo.findPendingAggregatable()).resolves.toEqual(rows);
    });
  });

  describe('existsExpiringForRfqSupplier', () => {
    it('returns true when reminder exists', async () => {
      prisma.notification.findFirst.mockResolvedValue({ id: 'n1' });
      await expect(
        repo.existsExpiringForRfqSupplier('rfq1', 's1'),
      ).resolves.toBe(true);
    });

    it('returns false when no reminder', async () => {
      prisma.notification.findFirst.mockResolvedValue(null);
      await expect(
        repo.existsExpiringForRfqSupplier('rfq1', 's1'),
      ).resolves.toBe(false);
    });
  });
});
