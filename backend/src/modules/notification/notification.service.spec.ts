import { NotificationService } from './notification.service';
import { NotificationType, SupplierInvitationStatus } from '@db';

describe('NotificationService', () => {
  let service: NotificationService;
  let notifRepo: {
    createForUsers: jest.Mock;
    markEmailSent: jest.Mock;
    findPendingAggregatable: jest.Mock;
    existsExpiringForRfqSupplier: jest.Mock;
    findDisabledEmailTypes: jest.Mock;
    findForUserPage: jest.Mock;
    countUnread: jest.Mock;
    markRead: jest.Mock;
    markAllRead: jest.Mock;
  };
  let userRepo: { findOrgAdmins: jest.Mock };
  let rfqRepo: { findExpiringWithInvitations: jest.Mock };
  let email: {
    sendNotificationEmail: jest.Mock;
    sendQuotationDigest: jest.Mock;
    sendExternalSupplierInvitationEmail: jest.Mock;
  };
  let prisma: { externalSupplierInvitation: { findUnique: jest.Mock } };

  beforeEach(() => {
    notifRepo = {
      createForUsers: jest.fn().mockResolvedValue([]),
      markEmailSent: jest.fn().mockResolvedValue(undefined),
      findPendingAggregatable: jest.fn().mockResolvedValue([]),
      existsExpiringForRfqSupplier: jest.fn().mockResolvedValue(false),
      findDisabledEmailTypes: jest.fn().mockResolvedValue(new Map()),
      findForUserPage: jest.fn(),
      countUnread: jest.fn(),
      markRead: jest.fn(),
      markAllRead: jest.fn(),
    };
    userRepo = { findOrgAdmins: jest.fn() };
    rfqRepo = { findExpiringWithInvitations: jest.fn().mockResolvedValue([]) };
    email = {
      sendNotificationEmail: jest.fn().mockResolvedValue(undefined),
      sendQuotationDigest: jest.fn().mockResolvedValue(undefined),
      sendExternalSupplierInvitationEmail: jest
        .fn()
        .mockResolvedValue(undefined),
    };
    prisma = {
      externalSupplierInvitation: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    };
    service = new NotificationService(
      notifRepo as never,
      userRepo as never,
      rfqRepo as never,
      prisma as never,
      email as never,
    );
    jest.spyOn(service['logger'], 'error').mockImplementation(() => undefined);
    jest.spyOn(service['logger'], 'warn').mockImplementation(() => undefined);
  });

  describe('notifyOrgAdmins', () => {
    it('skips (no create) when the org has no admins', async () => {
      userRepo.findOrgAdmins.mockResolvedValue([]);

      await service.notifyOrgAdmins({
        organizationId: 'org1',
        type: NotificationType.REQUEST_SENT,
        title: 't',
        message: 'm',
        emailMode: 'immediate',
      });

      expect(notifRepo.createForUsers).not.toHaveBeenCalled();
      expect(email.sendNotificationEmail).not.toHaveBeenCalled();
    });

    it('immediate mode sends an email per admin and marks rows sent', async () => {
      userRepo.findOrgAdmins.mockResolvedValue([
        { id: 'u1', email: 'a@x.com' },
        { id: 'u2', email: 'b@x.com' },
      ]);
      notifRepo.createForUsers.mockResolvedValue([
        { id: 'n1', userId: 'u1' },
        { id: 'n2', userId: 'u2' },
      ]);

      await service.notifyRfqInvitation('org1', { rfqNumber: 'RFQ-1' });

      expect(notifRepo.createForUsers).toHaveBeenCalledWith(
        ['u1', 'u2'],
        expect.objectContaining({
          type: NotificationType.REQUEST_SENT,
          channel: 'BOTH',
          organizationId: 'org1',
        }),
        { channelsByUserId: {} },
      );
      expect(email.sendNotificationEmail).toHaveBeenCalledTimes(2);
      expect(notifRepo.markEmailSent).toHaveBeenCalledWith(
        ['n1', 'n2'],
        expect.any(Date),
      );
    });

    it('routes opted-out users to IN_APP and skips their email', async () => {
      userRepo.findOrgAdmins.mockResolvedValue([
        { id: 'u1', email: 'a@x.com' },
        { id: 'u2', email: 'b@x.com' },
      ]);
      notifRepo.findDisabledEmailTypes.mockResolvedValue(
        new Map([['u2', new Set([NotificationType.REQUEST_SENT])]]),
      );
      notifRepo.createForUsers.mockResolvedValue([
        { id: 'n1', userId: 'u1' },
        { id: 'n2', userId: 'u2' },
      ]);

      await service.notifyRfqInvitation('org1', { rfqNumber: 'RFQ-1' });

      expect(notifRepo.createForUsers).toHaveBeenCalledWith(
        ['u1', 'u2'],
        expect.objectContaining({
          type: NotificationType.REQUEST_SENT,
          channel: 'BOTH',
          organizationId: 'org1',
        }),
        { channelsByUserId: { u2: 'IN_APP' } },
      );
      expect(email.sendNotificationEmail).toHaveBeenCalledTimes(1);
      expect(email.sendNotificationEmail).toHaveBeenCalledWith(
        'a@x.com',
        NotificationType.REQUEST_SENT,
        expect.anything(),
      );
      expect(notifRepo.markEmailSent).toHaveBeenCalledWith(
        ['n1'],
        expect.any(Date),
      );
    });

    it('aggregated mode persists but does not email immediately', async () => {
      userRepo.findOrgAdmins.mockResolvedValue([
        { id: 'u1', email: 'a@x.com' },
      ]);
      notifRepo.createForUsers.mockResolvedValue([{ id: 'n1', userId: 'u1' }]);

      await service.notifyQuotationReceived('org1', { rfqNumber: 'RFQ-1' });

      expect(notifRepo.createForUsers).toHaveBeenCalled();
      expect(email.sendNotificationEmail).not.toHaveBeenCalled();
      expect(notifRepo.markEmailSent).not.toHaveBeenCalled();
    });

    it('never throws when dispatch fails (failures are logged)', async () => {
      userRepo.findOrgAdmins.mockRejectedValue(new Error('db down'));

      await expect(
        service.notifySupplierAwarded('org1', { rfqNumber: 'RFQ-1' }),
      ).resolves.toBeUndefined();
      expect(service['logger'].error).toHaveBeenCalled();
    });

    it('still marks successfully-sent rows when one email fails', async () => {
      userRepo.findOrgAdmins.mockResolvedValue([
        { id: 'u1', email: 'a@x.com' },
        { id: 'u2', email: 'b@x.com' },
      ]);
      notifRepo.createForUsers.mockResolvedValue([
        { id: 'n1', userId: 'u1' },
        { id: 'n2', userId: 'u2' },
      ]);
      email.sendNotificationEmail
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('smtp'));

      await service.notifyRfqInvitation('org1', { rfqNumber: 'RFQ-1' });

      expect(notifRepo.markEmailSent).toHaveBeenCalledWith(
        ['n1'],
        expect.any(Date),
      );
    });
  });

  describe('flushAggregatedEmails', () => {
    it('returns 0 when nothing is pending', async () => {
      notifRepo.findPendingAggregatable.mockResolvedValue([]);
      expect(await service.flushAggregatedEmails()).toBe(0);
    });

    it('sends one digest per recipient and marks the rows emailed', async () => {
      notifRepo.findPendingAggregatable.mockResolvedValue([
        {
          id: 'n1',
          userId: 'u1',
          user: { email: 'a@x.com' },
          data: { rfqId: 'r1', rfqNumber: 'RFQ-1' },
        },
        {
          id: 'n2',
          userId: 'u1',
          user: { email: 'a@x.com' },
          data: { rfqId: 'r1', rfqNumber: 'RFQ-1' },
        },
        {
          id: 'n3',
          userId: 'u2',
          user: { email: 'b@x.com' },
          data: { rfqId: 'r2', rfqNumber: 'RFQ-2' },
        },
      ]);

      const delivered = await service.flushAggregatedEmails();

      expect(delivered).toBe(2);
      expect(email.sendQuotationDigest).toHaveBeenCalledWith('a@x.com', [
        { rfqId: 'r1', rfqNumber: 'RFQ-1', rfqTitle: undefined, count: 2 },
      ]);
      expect(notifRepo.markEmailSent).toHaveBeenCalledWith(
        ['n1', 'n2'],
        expect.any(Date),
      );
    });
  });

  describe('scanExpiringRfqs', () => {
    it('notifies open invited suppliers and skips declined/submitted ones', async () => {
      rfqRepo.findExpiringWithInvitations.mockResolvedValue([
        {
          id: 'r1',
          rfqNumber: 'RFQ-1',
          title: 'T',
          deadline: new Date('2026-07-01'),
          organization: { name: 'City Pharmacy' },
          invitations: [
            { supplierOrgId: 's1', status: SupplierInvitationStatus.INVITED },
            { supplierOrgId: 's2', status: SupplierInvitationStatus.DECLINED },
            { supplierOrgId: 's3', status: SupplierInvitationStatus.VIEWED },
          ],
        },
      ]);
      userRepo.findOrgAdmins.mockResolvedValue([
        { id: 'u1', email: 'a@x.com' },
      ]);
      notifRepo.createForUsers.mockResolvedValue([{ id: 'n1', userId: 'u1' }]);

      const notified = await service.scanExpiringRfqs();

      expect(notified).toBe(2); // s1 + s3 only
    });

    it('skips suppliers that were already warned for the RFQ', async () => {
      rfqRepo.findExpiringWithInvitations.mockResolvedValue([
        {
          id: 'r1',
          rfqNumber: 'RFQ-1',
          title: 'T',
          deadline: new Date('2026-07-01'),
          organization: { name: 'P' },
          invitations: [
            { supplierOrgId: 's1', status: SupplierInvitationStatus.INVITED },
          ],
        },
      ]);
      notifRepo.existsExpiringForRfqSupplier.mockResolvedValue(true);

      expect(await service.scanExpiringRfqs()).toBe(0);
      expect(userRepo.findOrgAdmins).not.toHaveBeenCalled();
    });

    it('reminds the un-warned supplier even when another was already warned', async () => {
      rfqRepo.findExpiringWithInvitations.mockResolvedValue([
        {
          id: 'r1',
          rfqNumber: 'RFQ-1',
          title: 'T',
          deadline: new Date('2026-07-01'),
          organization: { name: 'P' },
          invitations: [
            { supplierOrgId: 's1', status: SupplierInvitationStatus.INVITED },
            { supplierOrgId: 's2', status: SupplierInvitationStatus.VIEWED },
          ],
        },
      ]);
      // s1 already warned on a prior (partial) run; s2 has not been.
      notifRepo.existsExpiringForRfqSupplier.mockImplementation(
        (_rfqId: string, supplierOrgId: string) =>
          Promise.resolve(supplierOrgId === 's1'),
      );
      userRepo.findOrgAdmins.mockResolvedValue([
        { id: 'u1', email: 'a@x.com' },
      ]);
      notifRepo.createForUsers.mockResolvedValue([{ id: 'n1', userId: 'u1' }]);

      expect(await service.scanExpiringRfqs()).toBe(1); // s2 only
    });
  });
});
