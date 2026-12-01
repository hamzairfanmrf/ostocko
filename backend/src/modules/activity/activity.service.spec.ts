import { ActivityService } from './activity.service';
import {
  NOTIFICATION_ACTION,
  NOTIFICATION_CATEGORY,
} from './activity.constants';
import { ActivityAction, ActivityCategory, NotificationType } from '@db';

describe('ActivityService', () => {
  let service: ActivityService;
  let activityRepo: {
    create: jest.Mock;
    findOrgPage: jest.Mock;
  };

  const user = {
    id: 'u1',
    email: 'ami@test.tn',
    firstName: 'Amina',
    lastName: 'Test',
    organizationId: 'org1',
  };

  beforeEach(() => {
    activityRepo = {
      create: jest.fn().mockResolvedValue({ id: 'a1' }),
      findOrgPage: jest.fn().mockResolvedValue([[], 0]),
    };
    service = new ActivityService(activityRepo as never);
    jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
  });

  describe('record', () => {
    it('persists a row with the actor full name', async () => {
      await service.record({
        category: ActivityCategory.RFQ,
        action: ActivityAction.SENT,
        title: 'RFQ sent: RFQ-2026-00010',
        message: 'Sent RFQ-2026-00010 to 1 supplier(s)',
        organizationId: 'org1',
        actor: user as never,
        data: { rfqId: 'r1' },
        entityType: 'rfq',
        entityId: 'r1',
      });

      expect(activityRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          category: ActivityCategory.RFQ,
          action: ActivityAction.SENT,
          organizationId: 'org1',
          actorId: 'u1',
          actorName: 'Amina Test',
        }),
        undefined,
      );
    });

    it('falls back to actorName for system events', async () => {
      await service.record({
        category: ActivityCategory.CATALOG,
        action: ActivityAction.PROCESSED,
        title: 't',
        message: 'm',
        organizationId: 'org1',
        actorName: 'OCR',
      });

      expect(activityRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ actorId: null, actorName: 'OCR' }),
        undefined,
      );
    });

    it('defaults actorName to System when no actor is given', async () => {
      await service.record({
        category: ActivityCategory.SUBSCRIPTION,
        action: ActivityAction.EXPIRED,
        title: 't',
        message: 'm',
        organizationId: 'org1',
      });

      expect(activityRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ actorName: 'System' }),
        undefined,
      );
    });

    it('never throws when the persistence fails', async () => {
      activityRepo.create.mockRejectedValue(new Error('db down'));
      await expect(
        service.record({
          category: ActivityCategory.RFQ,
          action: ActivityAction.CREATED,
          title: 't',
          message: 'm',
          organizationId: 'org1',
          actor: user as never,
        }),
      ).resolves.toBeUndefined();
    });
  });

  describe('listForOrganization', () => {
    it('passes filters through and returns a paginated result', async () => {
      activityRepo.findOrgPage.mockResolvedValue([[{ id: 'a1' }], 1]);

      const result = await service.listForOrganization('org1', {
        page: 2,
        limit: 10,
        sortBy: 'createdAt',
        order: 'desc',
        category: ActivityCategory.RFQ,
        action: ActivityAction.SENT,
        search: 'RFQ-2026',
        from: '2026-08-01T00:00:00.000Z',
        to: '2026-08-16T00:00:00.000Z',
      });

      expect(activityRepo.findOrgPage).toHaveBeenCalledWith(
        'org1',
        expect.objectContaining({
          skip: 10,
          take: 10,
          category: ActivityCategory.RFQ,
          action: ActivityAction.SENT,
          search: 'RFQ-2026',
        }),
      );
      expect(result.data).toEqual([{ id: 'a1' }]);
      expect(result.page).toBe(2);
      expect(result.limit).toBe(10);
      expect(result.totalPages).toBe(1);
    });
  });
});

describe('activity.constants', () => {
  it('maps every NotificationType to a category and an action', () => {
    const types = Object.values(NotificationType);
    expect(types.length).toBeGreaterThan(0);
    for (const type of types) {
      expect(NOTIFICATION_CATEGORY[type]).toBeDefined();
      expect(NOTIFICATION_ACTION[type]).toBeDefined();
    }
  });
});
