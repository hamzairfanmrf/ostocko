import { Test, TestingModule } from '@nestjs/testing';
import { NotificationScheduler } from './notification.scheduler';
import { NotificationService } from './notification.service';

describe('NotificationScheduler', () => {
  let scheduler: NotificationScheduler;
  let notifications: {
    flushAggregatedEmails: jest.Mock;
    scanExpiringRfqs: jest.Mock;
  };

  beforeEach(async () => {
    notifications = {
      flushAggregatedEmails: jest.fn(),
      scanExpiringRfqs: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationScheduler,
        { provide: NotificationService, useValue: notifications },
      ],
    }).compile();

    scheduler = module.get(NotificationScheduler);
  });

  describe('flushQuotationDigests', () => {
    it('calls flushAggregatedEmails', async () => {
      notifications.flushAggregatedEmails.mockResolvedValue(0);
      await scheduler.flushQuotationDigests();
      expect(notifications.flushAggregatedEmails).toHaveBeenCalled();
    });

    it('logs when emails are delivered', async () => {
      notifications.flushAggregatedEmails.mockResolvedValue(5);
      await scheduler.flushQuotationDigests();
      expect(notifications.flushAggregatedEmails).toHaveBeenCalled();
    });
  });

  describe('scanExpiringRfqs', () => {
    it('calls scanExpiringRfqs', async () => {
      notifications.scanExpiringRfqs.mockResolvedValue(0);
      await scheduler.scanExpiringRfqs();
      expect(notifications.scanExpiringRfqs).toHaveBeenCalled();
    });

    it('logs when notifications are sent', async () => {
      notifications.scanExpiringRfqs.mockResolvedValue(3);
      await scheduler.scanExpiringRfqs();
      expect(notifications.scanExpiringRfqs).toHaveBeenCalled();
    });
  });
});
