import { Test, TestingModule } from '@nestjs/testing';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AiGatewayService } from './ai-gateway.service';
import { OrganizationType } from '@db';

describe('AdminController', () => {
  let controller: AdminController;
  let adminService: jest.Mocked<AdminService>;

  beforeEach(async () => {
    const mockAdminService = {
      listOrganizations: jest.fn(),
      getOrganization: jest.fn(),
      createOrganization: jest.fn(),
      updateOrganization: jest.fn(),
      listUsers: jest.fn(),
      getUser: jest.fn(),
      createUser: jest.fn(),
      updateUser: jest.fn(),
      resetUserPassword: jest.fn(),
      listRfqs: jest.fn(),
      getRfq: jest.fn(),
      listRoles: jest.fn(),
      getSettings: jest.fn(),
      updateSettings: jest.fn(),
      getPlatformStats: jest.fn(),
    };

    const mockAiGatewayService = {
      listPrompts: jest.fn(),
      getPrompt: jest.fn(),
      registerPrompt: jest.fn(),
      updatePrompt: jest.fn(),
      deletePrompt: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminController],
      providers: [
        { provide: AdminService, useValue: mockAdminService },
        { provide: AiGatewayService, useValue: mockAiGatewayService },
      ],
    }).compile();

    controller = module.get<AdminController>(AdminController);
    adminService = module.get(AdminService);
  });

  describe('listOrganizations', () => {
    it('merges query params and delegates to service', async () => {
      adminService.listOrganizations.mockResolvedValue({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      await controller.listOrganizations(
        { page: 1, limit: 20 },
        'PHARMACY',
        'ACTIVE',
      );
      expect(adminService.listOrganizations).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        type: 'PHARMACY',
        status: 'ACTIVE',
      });
    });
  });

  describe('getPlatformStats', () => {
    it('delegates to adminService.getPlatformStats', async () => {
      adminService.getPlatformStats.mockResolvedValue({
        currency: 'EUR',
        kpis: {},
      } as any);
      await controller.getPlatformStats();
      expect(adminService.getPlatformStats).toHaveBeenCalled();
    });
  });

  describe('getOrganization', () => {
    it('delegates to adminService.getOrganization', async () => {
      adminService.getOrganization.mockResolvedValue({ id: 'org-1' } as any);
      await controller.getOrganization('org-1');
      expect(adminService.getOrganization).toHaveBeenCalledWith('org-1');
    });
  });

  describe('createOrganization', () => {
    it('delegates to adminService.createOrganization', async () => {
      const dto: any = {
        name: 'New Org',
        type: OrganizationType.PHARMACY,
        email: 'a@b.com',
      };
      adminService.createOrganization.mockResolvedValue({
        id: 'new-org',
      } as any);
      await controller.createOrganization(dto);
      expect(adminService.createOrganization).toHaveBeenCalledWith(dto);
    });
  });

  describe('updateOrganization', () => {
    it('delegates to adminService.updateOrganization', async () => {
      const dto: any = { name: 'Updated' };
      const user: any = { id: 'admin-1' };
      adminService.updateOrganization.mockResolvedValue({ id: 'org-1' } as any);
      await controller.updateOrganization('org-1', dto, user);
      expect(adminService.updateOrganization).toHaveBeenCalledWith(
        'org-1',
        dto,
        user,
      );
    });
  });

  describe('listUsers', () => {
    it('merges query params and delegates to service', async () => {
      adminService.listUsers.mockResolvedValue({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      await controller.listUsers({ page: 1, limit: 20 }, 'PLATFORM');
      expect(adminService.listUsers).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        userType: 'PLATFORM',
      });
    });
  });

  describe('getUser', () => {
    it('delegates to adminService.getUser', async () => {
      adminService.getUser.mockResolvedValue({ id: 'u1' } as any);
      await controller.getUser('u1');
      expect(adminService.getUser).toHaveBeenCalledWith('u1');
    });
  });

  describe('createUser', () => {
    it('delegates to adminService.createUser', async () => {
      const dto: any = {
        email: 'a@b.com',
        firstName: 'A',
        lastName: 'B',
        password: 'pass',
      };
      adminService.createUser.mockResolvedValue({ id: 'new-u' } as any);
      await controller.createUser(dto);
      expect(adminService.createUser).toHaveBeenCalledWith(dto);
    });
  });

  describe('updateUser', () => {
    it('delegates to adminService.updateUser', async () => {
      const dto: any = { isActive: false };
      adminService.updateUser.mockResolvedValue({ id: 'u1' } as any);
      await controller.updateUser('u1', dto);
      expect(adminService.updateUser).toHaveBeenCalledWith('u1', dto);
    });
  });

  describe('resetUserPassword', () => {
    it('delegates to adminService.resetUserPassword', async () => {
      adminService.resetUserPassword.mockResolvedValue({
        message: 'Password reset successfully',
      });
      await controller.resetUserPassword('u1', { newPassword: 'newpass' });
      expect(adminService.resetUserPassword).toHaveBeenCalledWith(
        'u1',
        'newpass',
      );
    });
  });

  describe('listRfqs', () => {
    it('passes the validated query through to the service', async () => {
      adminService.listRfqs.mockResolvedValue({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      const query: any = {
        page: 1,
        limit: 20,
        status: 'SENT',
        search: 'amox',
        organizationId: 'org-1',
      };
      await controller.listRfqs(query);
      expect(adminService.listRfqs).toHaveBeenCalledWith(query);
    });
  });

  describe('getRfq', () => {
    it('delegates to adminService.getRfq', async () => {
      adminService.getRfq.mockResolvedValue({ id: 'rfq-1' } as any);
      await controller.getRfq('rfq-1');
      expect(adminService.getRfq).toHaveBeenCalledWith('rfq-1');
    });
  });

  describe('listRoles', () => {
    it('delegates to adminService.listRoles', async () => {
      adminService.listRoles.mockResolvedValue([]);
      await controller.listRoles();
      expect(adminService.listRoles).toHaveBeenCalled();
    });
  });

  describe('getSettings', () => {
    it('delegates to adminService.getSettings', async () => {
      adminService.getSettings.mockResolvedValue({
        platformName: 'PharmaProc',
      } as any);
      await controller.getSettings();
      expect(adminService.getSettings).toHaveBeenCalled();
    });
  });

  describe('updateSettings', () => {
    it('delegates to adminService.updateSettings', async () => {
      const dto: any = { platformName: 'Updated' };
      adminService.updateSettings.mockResolvedValue({ id: 's1' } as any);
      await controller.updateSettings(dto);
      expect(adminService.updateSettings).toHaveBeenCalledWith(dto);
    });
  });
});
