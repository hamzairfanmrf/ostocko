import { Test, TestingModule } from '@nestjs/testing';
import { NotificationController } from './notification.controller';
import { NotificationService } from './notification.service';

describe('NotificationController', () => {
  let controller: NotificationController;
  let service: {
    listForUser: jest.Mock;
    unreadCount: jest.Mock;
    markAllRead: jest.Mock;
    markRead: jest.Mock;
  };

  const user = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'PHARMACY' },
  };

  beforeEach(async () => {
    service = {
      listForUser: jest.fn(),
      unreadCount: jest.fn(),
      markAllRead: jest.fn(),
      markRead: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationController],
      providers: [{ provide: NotificationService, useValue: service }],
    }).compile();

    controller = module.get(NotificationController);
  });

  describe('list', () => {
    it('returns paginated notifications', async () => {
      service.listForUser.mockResolvedValue([[{ id: 'n1' }], 1]);
      const result = await controller.list(user as any, {});
      expect(result).toHaveProperty('data');
      expect(service.listForUser).toHaveBeenCalledWith(
        'u1',
        {
          type: undefined,
          isRead: undefined,
          search: undefined,
          dateFrom: undefined,
          dateTo: undefined,
          dateField: undefined,
          orderBy: { createdAt: 'desc' },
        },
        0,
        20,
      );
    });

    it('passes type / isRead / search filters through', async () => {
      service.listForUser.mockResolvedValue([[], 0]);
      await controller.list(user as any, {
        type: 'QUOTATION_RECEIVED',
        isRead: 'false',
        search: 'urgent',
      });
      expect(service.listForUser).toHaveBeenCalledWith(
        'u1',
        expect.objectContaining({
          type: 'QUOTATION_RECEIVED',
          isRead: 'false',
          search: 'urgent',
        }),
        0,
        20,
      );
    });
  });

  describe('unreadCount', () => {
    it('returns unread count', async () => {
      service.unreadCount.mockResolvedValue(3);
      const result = await controller.unreadCount(user as any);
      expect(result).toEqual({ unread: 3 });
    });
  });

  describe('markAllRead', () => {
    it('returns updated count', async () => {
      service.markAllRead.mockResolvedValue(5);
      const result = await controller.markAllRead(user as any);
      expect(result).toEqual({ updated: 5 });
      expect(service.markAllRead).toHaveBeenCalledWith('u1');
    });
  });

  describe('markRead', () => {
    it('marks single notification as read', async () => {
      service.markRead.mockResolvedValue(1);
      const result = await controller.markRead(user as any, 'n1');
      expect(result).toEqual({ updated: 1 });
      expect(service.markRead).toHaveBeenCalledWith('n1', 'u1');
    });
  });
});
