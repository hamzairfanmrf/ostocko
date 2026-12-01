import { Test, TestingModule } from '@nestjs/testing';
import { NotificationType } from '@db';
import { NotificationRepository } from '@/repositories/notification.repository';
import { OrganizationVerificationRepository } from '@/repositories/organization-verification.repository';
import { NotificationService } from '@/modules/notification/notification.service';
import { VerificationScheduler } from './verification.scheduler';

const now = new Date();
const future = new Date(now.getTime() + 24 * 60 * 60 * 1000);
const past = new Date(now.getTime() - 24 * 60 * 60 * 1000);

describe('VerificationScheduler', () => {
  let scheduler: VerificationScheduler;
  let verificationRepo: {
    findUnverifiedWithDeadlineWithin: jest.Mock;
    findUnverifiedWithExpiredDeadline: jest.Mock;
  };
  let notifRepo: { existsVerificationDeadlineNotice: jest.Mock };
  let notifications: { notifyOrgAdmins: jest.Mock };

  beforeEach(async () => {
    verificationRepo = {
      findUnverifiedWithDeadlineWithin: jest.fn().mockResolvedValue([]),
      findUnverifiedWithExpiredDeadline: jest.fn().mockResolvedValue([]),
    };
    notifRepo = {
      existsVerificationDeadlineNotice: jest.fn().mockResolvedValue(false),
    };
    notifications = { notifyOrgAdmins: jest.fn().mockResolvedValue(undefined) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificationScheduler,
        {
          provide: OrganizationVerificationRepository,
          useValue: verificationRepo,
        },
        { provide: NotificationRepository, useValue: notifRepo },
        { provide: NotificationService, useValue: notifications },
      ],
    }).compile();

    scheduler = module.get(VerificationScheduler);
  });

  it('sends approaching and expired reminders', async () => {
    verificationRepo.findUnverifiedWithDeadlineWithin.mockResolvedValue([
      {
        organizationId: 'org1',
        verificationDeadline: future,
        organization: { name: 'A' },
      },
    ]);
    verificationRepo.findUnverifiedWithExpiredDeadline.mockResolvedValue([
      {
        organizationId: 'org2',
        verificationDeadline: past,
        organization: { name: 'B' },
      },
    ]);

    await scheduler.scanDeadlines();

    expect(notifications.notifyOrgAdmins).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org1',
        type: NotificationType.VERIFICATION_DEADLINE_APPROACHING,
      }),
    );
    expect(notifications.notifyOrgAdmins).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org2',
        type: NotificationType.VERIFICATION_DEADLINE_EXPIRED,
      }),
    );
  });

  it('skips orgs already notified for the same reminder type', async () => {
    verificationRepo.findUnverifiedWithDeadlineWithin.mockResolvedValue([
      {
        organizationId: 'org1',
        verificationDeadline: future,
        organization: { name: 'A' },
      },
    ]);
    notifRepo.existsVerificationDeadlineNotice.mockResolvedValue(true);

    await scheduler.scanDeadlines();

    expect(notifications.notifyOrgAdmins).not.toHaveBeenCalled();
  });

  it('skips rows without a deadline', async () => {
    verificationRepo.findUnverifiedWithExpiredDeadline.mockResolvedValue([
      {
        organizationId: 'org2',
        verificationDeadline: null,
        organization: { name: 'B' },
      },
    ]);

    await scheduler.scanDeadlines();

    expect(notifications.notifyOrgAdmins).not.toHaveBeenCalled();
  });

  it('does nothing when there are no deadline rows', async () => {
    await scheduler.scanDeadlines();
    expect(notifications.notifyOrgAdmins).not.toHaveBeenCalled();
  });
});
