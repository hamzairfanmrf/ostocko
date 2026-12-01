import { Test, TestingModule } from '@nestjs/testing';
import { AdminService } from './admin.service';
import { EmailService } from '@/modules/email/email.service';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';
import { PlatformSettingsRepository } from '@/repositories/platform-settings.repository';
import { RfqRepository } from '@/repositories/rfq.repository';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { PrismaService } from '@/prisma/prisma.service';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { NotificationService } from '@/modules/notification/notification.service';
import { ActivityService } from '@/modules/activity/activity.service';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed-password'),
}));

describe('AdminService', () => {
  let service: AdminService;
  let emailService: jest.Mocked<EmailService>;
  let userRepo: {
    findByEmail: jest.Mock;
    findById: jest.Mock;
    findByIdForAdmin: jest.Mock;
    findUsersAdminPage: jest.Mock;
    createMember: jest.Mock;
    update: jest.Mock;
    updatePassword: jest.Mock;
    resetVerificationResend: jest.Mock;
  };
  let orgRepo: {
    findById: jest.Mock;
    findByIdForAdmin: jest.Mock;
    findAnyById: jest.Mock;
    findOrgsPage: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  let roleRepo: {
    findById: jest.Mock;
    findByName: jest.Mock;
    findAll: jest.Mock;
  };
  let verificationTokenRepo: { create: jest.Mock };
  let refreshTokenRepo: { revokeAllForUser: jest.Mock };
  let settingsRepo: { findFirst: jest.Mock; upsert: jest.Mock };
  let rfqRepo: { findAllRfqsPage: jest.Mock; findById: jest.Mock };
  let prisma: {
    organizationSubscription: {
      findMany: jest.Mock;
      count: jest.Mock;
      findUnique: jest.Mock;
    };
    rfq: { count: jest.Mock };
    quotation: { count: jest.Mock };
    catalog: { count: jest.Mock };
    externalSupplier: { count: jest.Mock };
    organization: { count: jest.Mock; findMany: jest.Mock };
    user: { count: jest.Mock };
    awardAllocation: { findMany: jest.Mock; groupBy: jest.Mock };
    purchaseOrder: { count: jest.Mock; findMany: jest.Mock };
    activity: { findMany: jest.Mock };
    rfqItem: { findMany: jest.Mock };
  };

  beforeEach(async () => {
    userRepo = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      findByIdForAdmin: jest.fn(),
      findUsersAdminPage: jest.fn(),
      createMember: jest.fn(),
      update: jest.fn(),
      updatePassword: jest.fn().mockResolvedValue(undefined),
      resetVerificationResend: jest.fn().mockResolvedValue(undefined),
    };
    orgRepo = {
      findById: jest.fn(),
      findByIdForAdmin: jest.fn(),
      findAnyById: jest.fn(),
      findOrgsPage: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    };
    roleRepo = {
      findById: jest.fn(),
      findByName: jest.fn(),
      findAll: jest.fn().mockResolvedValue([]),
    };
    verificationTokenRepo = { create: jest.fn().mockResolvedValue({}) };
    refreshTokenRepo = {
      revokeAllForUser: jest.fn().mockResolvedValue(undefined),
    };
    settingsRepo = {
      findFirst: jest.fn(),
      upsert: jest.fn(),
    };
    rfqRepo = {
      findAllRfqsPage: jest.fn(),
      findById: jest.fn(),
    };

    prisma = {
      organizationSubscription: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        findUnique: jest.fn().mockResolvedValue(null),
      },
      rfq: { count: jest.fn().mockResolvedValue(0) },
      quotation: { count: jest.fn().mockResolvedValue(0) },
      catalog: { count: jest.fn().mockResolvedValue(0) },
      externalSupplier: { count: jest.fn().mockResolvedValue(0) },
      organization: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      user: { count: jest.fn().mockResolvedValue(0) },
      awardAllocation: {
        findMany: jest.fn().mockResolvedValue([]),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      rfqItem: { findMany: jest.fn().mockResolvedValue([]) },
      purchaseOrder: {
        count: jest.fn().mockResolvedValue(0),
        findMany: jest.fn().mockResolvedValue([]),
      },
      activity: { findMany: jest.fn().mockResolvedValue([]) },
    };

    const notifications = {
      notifyOrgStatusChange: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AdminService,
        {
          provide: EmailService,
          useValue: {
            sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
          },
        },
        { provide: UserRepository, useValue: userRepo },
        { provide: OrganizationRepository, useValue: orgRepo },
        { provide: RoleRepository, useValue: roleRepo },
        {
          provide: VerificationTokenRepository,
          useValue: verificationTokenRepo,
        },
        { provide: RefreshTokenRepository, useValue: refreshTokenRepo },
        { provide: PlatformSettingsRepository, useValue: settingsRepo },
        { provide: RfqRepository, useValue: rfqRepo },
        {
          provide: SettingsCacheService,
          useValue: {
            getSettings: jest.fn().mockResolvedValue({
              platformName: 'Test',
              supportEmail: 'test@test.com',
              platformUrl: 'http://localhost:3000',
              allowSelfRegistration: true,
              requireEmailVerification: true,
              enableAuditLogging: true,
              maintenanceMode: false,
              maintenanceMessage: null,
              maxUsersPerOrganization: null,
            }),
            invalidateCache: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: PrismaService,
          useValue: prisma,
        },
        { provide: NotificationService, useValue: notifications },
        {
          provide: ActivityService,
          useValue: { record: jest.fn().mockResolvedValue(undefined) },
        },
      ],
    }).compile();

    service = module.get<AdminService>(AdminService);
    emailService = module.get(EmailService);
  });

  describe('listRfqs', () => {
    it('returns paginated RFQs across all orgs', async () => {
      rfqRepo.findAllRfqsPage.mockResolvedValue([[{ id: 'rfq-1' }], 1]);
      const result = await service.listRfqs({ page: 1, limit: 20 });
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('passes status, search and organizationId filters to repo', async () => {
      rfqRepo.findAllRfqsPage.mockResolvedValue([[], 0]);
      await service.listRfqs({
        status: 'SENT',
        search: 'amox',
        organizationId: 'org-1',
      });
      expect(rfqRepo.findAllRfqsPage).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'SENT',
          search: 'amox',
          organizationId: 'org-1',
        }),
        expect.any(Object),
      );
    });
  });

  describe('getRfq', () => {
    it('throws NotFoundException when RFQ not found', async () => {
      rfqRepo.findById.mockResolvedValue(null);
      await expect(service.getRfq('rfq-x')).rejects.toThrow(NotFoundException);
    });

    it('returns the RFQ when found', async () => {
      rfqRepo.findById.mockResolvedValue({ id: 'rfq-1', title: 'Amox order' });
      const result = await service.getRfq('rfq-1');
      expect(result).toEqual({ id: 'rfq-1', title: 'Amox order' });
    });
  });

  describe('listOrganizations', () => {
    it('returns paginated organizations', async () => {
      orgRepo.findOrgsPage.mockResolvedValue([[{ id: 'org-1' }], 1]);
      const result = await service.listOrganizations({ page: 1, limit: 20 });
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('uses default pagination when not provided', async () => {
      orgRepo.findOrgsPage.mockResolvedValue([[], 0]);
      const result = await service.listOrganizations({});
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
    });

    it('passes filters to repo', async () => {
      orgRepo.findOrgsPage.mockResolvedValue([[], 0]);
      await service.listOrganizations({
        type: 'PHARMACY',
        status: 'ACTIVE',
        search: 'pharma',
      });
      expect(orgRepo.findOrgsPage).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'PHARMACY',
          status: 'ACTIVE',
          search: 'pharma',
        }),
        expect.any(Object),
      );
    });
  });

  describe('getOrganization', () => {
    it('throws NotFoundException when org not found', async () => {
      orgRepo.findByIdForAdmin.mockResolvedValue(null);
      await expect(service.getOrganization('org-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns org when found', async () => {
      orgRepo.findByIdForAdmin.mockResolvedValue({
        id: 'org-1',
        name: 'Test Org',
      });
      const result = await service.getOrganization('org-1');
      expect(result).toEqual({ id: 'org-1', name: 'Test Org' });
    });
  });

  describe('createOrganization', () => {
    const data = {
      name: 'Test Pharmacy',
      type: 'PHARMACY' as any,
      email: 'test@pharmacy.com',
    };

    it('creates org with slugified name', async () => {
      orgRepo.create.mockResolvedValue({ id: 'org-1', slug: 'test-pharmacy' });
      const result = await service.createOrganization(data);
      expect(result).toEqual({ id: 'org-1', slug: 'test-pharmacy' });
      expect(orgRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ slug: 'test-pharmacy' }),
      );
    });

    it('retries with random suffix on slug collision', async () => {
      const uniqueViolation = { code: 'P2002' };
      orgRepo.create
        .mockRejectedValueOnce(uniqueViolation)
        .mockResolvedValueOnce({ id: 'org-2', slug: 'test-pharmacy-abc123' });

      const result = await service.createOrganization(data);
      expect(result.id).toBe('org-2');
      expect(orgRepo.create).toHaveBeenCalledTimes(2);
    });

    it('throws after exhausting 3 slug collision retries', async () => {
      const uniqueViolation = { code: 'P2002' };
      orgRepo.create.mockRejectedValue(uniqueViolation);

      await expect(service.createOrganization(data)).rejects.toEqual(
        uniqueViolation,
      );
      expect(orgRepo.create).toHaveBeenCalledTimes(3);
    });

    it('re-throws non-unique errors immediately', async () => {
      orgRepo.create.mockRejectedValue(new Error('Connection refused'));
      await expect(service.createOrganization(data)).rejects.toThrow(
        'Connection refused',
      );
      expect(orgRepo.create).toHaveBeenCalledTimes(1);
    });

    it('defaults status to ACTIVE when not provided', async () => {
      orgRepo.create.mockResolvedValue({ id: 'org-1' });
      await service.createOrganization(data);
      expect(orgRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ status: 'ACTIVE' }),
      );
    });
  });

  describe('updateOrganization', () => {
    it('throws NotFoundException when org not found', async () => {
      orgRepo.findAnyById.mockResolvedValue(null);
      await expect(
        service.updateOrganization('org-x', { name: 'New' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('updates org when found (including soft-deleted orgs)', async () => {
      orgRepo.findAnyById.mockResolvedValue({ id: 'org-1' });
      orgRepo.update.mockResolvedValue({ id: 'org-1', name: 'Updated' });

      const result = await service.updateOrganization('org-1', {
        name: 'Updated',
      });
      expect(result).toEqual({ id: 'org-1', name: 'Updated' });
    });
  });

  describe('listUsers', () => {
    it('returns paginated users', async () => {
      userRepo.findUsersAdminPage.mockResolvedValue([[{ id: 'u1' }], 1]);
      const result = await service.listUsers({ page: 1, limit: 20 });
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('passes userType filter to repo', async () => {
      userRepo.findUsersAdminPage.mockResolvedValue([[], 0]);
      await service.listUsers({ userType: 'PLATFORM' });
      expect(userRepo.findUsersAdminPage).toHaveBeenCalledWith(
        expect.objectContaining({ userType: 'PLATFORM' }),
        expect.any(Object),
      );
    });
  });

  describe('getUser', () => {
    it('throws NotFoundException when user not found', async () => {
      userRepo.findByIdForAdmin.mockResolvedValue(null);
      await expect(service.getUser('user-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns user when found', async () => {
      userRepo.findByIdForAdmin.mockResolvedValue({
        id: 'u1',
        email: 'a@b.com',
      });
      const result = await service.getUser('u1');
      expect(result).toEqual({ id: 'u1', email: 'a@b.com' });
    });
  });

  describe('createUser', () => {
    const data = {
      email: 'new@test.com',
      firstName: 'Jane',
      lastName: 'Doe',
      password: 'pass123',
    };

    it('throws ConflictException when email already exists', async () => {
      userRepo.findByEmail.mockResolvedValue({ id: 'existing' });
      await expect(service.createUser(data)).rejects.toThrow(ConflictException);
    });

    it('throws NotFoundException when org does not exist for org user', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      orgRepo.findAnyById.mockResolvedValue(null);
      await expect(
        service.createUser({ ...data, organizationId: 'org-x' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('creates platform user with platform_admin role by default', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findByName.mockResolvedValue({ id: 'role-platform-admin' });
      userRepo.createMember.mockResolvedValue({
        id: 'u-new',
        email: data.email,
      });

      await service.createUser(data);
      expect(userRepo.createMember).toHaveBeenCalledWith(
        expect.objectContaining({ userType: 'PLATFORM' }),
      );
      expect(roleRepo.findByName).toHaveBeenCalledWith('platform_admin');
    });

    it('creates org user with organization_admin role by default', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      orgRepo.findAnyById.mockResolvedValue({ id: 'org-1' });
      roleRepo.findByName.mockResolvedValue({ id: 'role-org-admin' });
      userRepo.createMember.mockResolvedValue({
        id: 'u-new',
        email: data.email,
      });

      await service.createUser({ ...data, organizationId: 'org-1' });
      expect(userRepo.createMember).toHaveBeenCalledWith(
        expect.objectContaining({
          userType: 'ORGANIZATION',
          organizationId: 'org-1',
        }),
      );
      expect(roleRepo.findByName).toHaveBeenCalledWith('organization_admin');
    });

    it('uses provided roleId when specified', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      userRepo.createMember.mockResolvedValue({ id: 'u-new' });

      await service.createUser({ ...data, roleId: 'custom-role' });
      expect(userRepo.createMember).toHaveBeenCalledWith(
        expect.objectContaining({ roleId: 'custom-role' }),
      );
      expect(roleRepo.findByName).not.toHaveBeenCalled();
    });

    it('sends verification email after creation', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findByName.mockResolvedValue({ id: 'role-1' });
      userRepo.createMember.mockResolvedValue({ id: 'u-new' });

      await service.createUser(data);
      expect(verificationTokenRepo.create).toHaveBeenCalled();
      expect(emailService.sendVerificationEmail).toHaveBeenCalledWith(
        data.email,
        expect.any(String),
      );
    });
  });

  describe('updateUser', () => {
    it('throws NotFoundException when user not found', async () => {
      userRepo.findById.mockResolvedValue(null);
      await expect(
        service.updateUser('user-x', { isActive: false }),
      ).rejects.toThrow(NotFoundException);
    });

    it('updates user when found (including soft-deleted users)', async () => {
      userRepo.findById.mockResolvedValue({ id: 'u1' });
      userRepo.update.mockResolvedValue({ id: 'u1', isActive: false });

      const result = await service.updateUser('u1', { isActive: false });
      expect(result).toEqual({ id: 'u1', isActive: false });
    });
  });

  describe('resetUserPassword', () => {
    it('throws NotFoundException when user not found', async () => {
      userRepo.findById.mockResolvedValue(null);
      await expect(
        service.resetUserPassword('user-x', 'newpass'),
      ).rejects.toThrow(NotFoundException);
    });

    it('hashes and updates password', async () => {
      userRepo.findById.mockResolvedValue({ id: 'u1' });

      const result = await service.resetUserPassword('u1', 'newpass');
      expect(result.message).toBe('Password reset successfully');
      expect(userRepo.updatePassword).toHaveBeenCalledWith(
        'u1',
        'hashed-password',
      );
    });

    it('revokes all refresh tokens after password reset', async () => {
      userRepo.findById.mockResolvedValue({ id: 'u1' });

      await service.resetUserPassword('u1', 'newpass');
      expect(refreshTokenRepo.revokeAllForUser).toHaveBeenCalledWith('u1');
    });
  });

  describe('listRoles', () => {
    it('delegates to roleRepo', async () => {
      roleRepo.findAll.mockResolvedValue([{ id: 'r1', name: 'admin' }]);
      const result = await service.listRoles();
      expect(result).toEqual([{ id: 'r1', name: 'admin' }]);
    });
  });

  describe('getSettings', () => {
    it('returns settings from repo when they exist', async () => {
      settingsRepo.findFirst.mockResolvedValue({ platformName: 'PPB' });
      const result = await service.getSettings();
      expect(result).toEqual({ platformName: 'PPB' });
    });

    it('returns platform defaults when no settings row exists', async () => {
      settingsRepo.findFirst.mockResolvedValue(null);
      const result = await service.getSettings();
      expect(result.platformName).toBe('PharmaProc');
      expect(result.allowSelfRegistration).toBe(true);
    });
  });

  describe('updateSettings', () => {
    it('delegates to settingsRepo.upsert', async () => {
      const updated = {
        platformName: 'New PPB',
        supportEmail: 'support@ppb.com',
      };
      settingsRepo.upsert.mockResolvedValue(updated);

      const result = await service.updateSettings({ platformName: 'New PPB' });
      expect(result).toEqual(updated);
      expect(settingsRepo.upsert).toHaveBeenCalledWith({
        platformName: 'New PPB',
      });
    });
  });

  describe('getPlatformStats', () => {
    it('aggregates platform KPIs, trends and top organizations', async () => {
      const now = new Date();
      const thisMonth = new Date(now.getFullYear(), now.getMonth(), 5);
      const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 5);

      prisma.organization.count
        .mockResolvedValueOnce(10) // pharmacies total
        .mockResolvedValueOnce(2) // pharmacies this month
        .mockResolvedValueOnce(1) // pharmacies last month
        .mockResolvedValueOnce(4) // suppliers total
        .mockResolvedValueOnce(1) // suppliers this month
        .mockResolvedValueOnce(1); // suppliers last month
      prisma.user.count.mockResolvedValueOnce(120);
      prisma.organization.findMany.mockResolvedValueOnce([
        {
          id: 'org1',
          name: 'A Pharma',
          type: 'PHARMACY',
          status: 'ACTIVE',
          country: 'Canada',
          createdAt: thisMonth,
          _count: { members: 5 },
        },
        {
          id: 'org2',
          name: 'B Supply',
          type: 'SUPPLIER',
          status: 'ACTIVE',
          country: 'USA',
          createdAt: lastMonth,
          _count: { members: 3 },
        },
      ]);
      prisma.awardAllocation.findMany.mockResolvedValueOnce([
        {
          organizationId: 'org1',
          awardedQuantity: 10,
          awardedUnitPrice: 8,
          createdAt: thisMonth,
        },
      ]);
      prisma.purchaseOrder.findMany.mockResolvedValueOnce([
        { organizationId: 'org1', createdAt: thisMonth },
      ]);
      prisma.activity.findMany.mockResolvedValueOnce([
        {
          id: 'a1',
          title: 'Award placed',
          message: 'Awarded 10 units',
          action: 'AWARDED',
          createdAt: now,
        },
      ]);
      prisma.awardAllocation.groupBy.mockResolvedValueOnce([
        { rfqItemId: 'item1', _sum: { awardedQuantity: 10 } },
      ]);
      prisma.rfqItem.findMany.mockResolvedValueOnce([
        { id: 'item1', productName: 'Amoxicillin 500mg' },
      ]);

      const result = await service.getPlatformStats();

      expect(result.kpis.totalPharmacies).toBe(10);
      expect(result.kpis.totalPharmaciesChange).toBe('↑ 100.0% vs last month');
      expect(result.kpis.totalSuppliers).toBe(4);
      expect(result.kpis.totalUsers).toBe(120);
      expect(result.kpis.monthlyRevenue).toBe(80);
      expect(result.kpis.ordersThisMonth).toBe(1);

      expect(result.revenueTrend).toHaveLength(12);
      const currentLabel = now.toLocaleString('en-US', { month: 'short' });
      const lastLabel = lastMonth.toLocaleString('en-US', { month: 'short' });
      const currentRevenue = result.revenueTrend.find(
        (entry) => entry.month === currentLabel,
      );
      const currentOrders = result.orderVolumeTrend.find(
        (entry) => entry.month === currentLabel,
      );
      expect(currentRevenue?.revenue).toBe(80);
      expect(currentOrders?.orders).toBe(1);

      const currentTenant = result.tenantGrowth.find(
        (entry) => entry.month === currentLabel,
      );
      const lastTenant = result.tenantGrowth.find(
        (entry) => entry.month === lastLabel,
      );
      expect(lastTenant).toEqual({
        month: lastLabel,
        pharmacies: 0,
        suppliers: 1,
      });
      expect(currentTenant).toEqual({
        month: currentLabel,
        pharmacies: 1,
        suppliers: 1,
      });

      expect(result.topOrganizations).toEqual([
        {
          id: 'org1',
          name: 'A Pharma',
          type: 'pharmacy',
          activeUsers: 5,
          monthlyOrders: 1,
          revenue: 80,
          status: 'active',
        },
        {
          id: 'org2',
          name: 'B Supply',
          type: 'supplier',
          activeUsers: 3,
          monthlyOrders: 0,
          revenue: 0,
          status: 'active',
        },
      ]);

      expect(result.pharmaciesByCountryTrend).toEqual([
        { country: 'Canada', count: 1 },
      ]);

      expect(result.suppliersByCountryTrend).toEqual([
        { country: 'USA', count: 1 },
      ]);

      expect(result.topProducts).toEqual([
        { name: 'Amoxicillin 500mg', count: 10 },
      ]);

      expect(result.recentActivity).toEqual([
        {
          id: 'a1',
          title: 'Award placed',
          description: 'Awarded 10 units',
          timestamp: expect.any(String),
          type: 'success',
        },
      ]);
    });
  });
});
