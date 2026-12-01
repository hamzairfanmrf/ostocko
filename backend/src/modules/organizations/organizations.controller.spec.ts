import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { ForbiddenException } from '@nestjs/common';

describe('OrganizationsController', () => {
  let controller: OrganizationsController;
  let orgsService: jest.Mocked<OrganizationsService>;

  beforeEach(async () => {
    const mockOrgsService = {
      findById: jest.fn(),
      update: jest.fn(),
      invite: jest.fn(),
      validateInviteToken: jest.fn(),
      acceptInvite: jest.fn(),
      getInvites: jest.fn(),
      cancelInvite: jest.fn(),
      resendInvite: jest.fn(),
      getMembers: jest.fn(),
      updateMemberRole: jest.fn(),
      removeMember: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrganizationsController],
      providers: [{ provide: OrganizationsService, useValue: mockOrgsService }],
    }).compile();

    controller = module.get<OrganizationsController>(OrganizationsController);
    orgsService = module.get(OrganizationsService);
  });

  function userWithOrg(orgId = 'org-1'): any {
    return { id: 'u1', organizationId: orgId, organization: { name: 'Org' } };
  }

  function userWithoutOrg(): any {
    return { id: 'u1', organizationId: null };
  }

  describe('getCurrent', () => {
    it('throws when user has no org', () => {
      expect(() => controller.getCurrent(userWithoutOrg())).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to orgsService.findById', async () => {
      orgsService.findById.mockResolvedValue({ id: 'org-1' } as any);
      await controller.getCurrent(userWithOrg());
      expect(orgsService.findById).toHaveBeenCalledWith('org-1');
    });
  });

  describe('updateCurrent', () => {
    it('throws when user has no org', () => {
      expect(() => controller.updateCurrent(userWithoutOrg(), {})).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to orgsService.update', async () => {
      orgsService.update.mockResolvedValue({ id: 'org-1' } as any);
      await controller.updateCurrent(userWithOrg(), { name: 'Updated' });
      expect(orgsService.update).toHaveBeenCalledWith('org-1', {
        name: 'Updated',
      });
    });
  });

  describe('invite', () => {
    it('delegates to orgsService.invite', async () => {
      orgsService.invite.mockResolvedValue({
        message: 'Invitation sent successfully',
      });
      const dto: any = { email: 'invited@test.com', roleId: 'role-1' };
      await controller.invite(userWithOrg(), dto);
      expect(orgsService.invite).toHaveBeenCalledWith(
        userWithOrg(),
        'invited@test.com',
        'role-1',
      );
    });
  });

  describe('validateInvite', () => {
    it('delegates to orgsService.validateInviteToken', async () => {
      orgsService.validateInviteToken.mockResolvedValue({
        email: 'a@b.com',
        orgName: 'Org',
      });
      await controller.validateInvite('some-token');
      expect(orgsService.validateInviteToken).toHaveBeenCalledWith(
        'some-token',
      );
    });
  });

  describe('acceptInvite', () => {
    it('delegates to orgsService.acceptInvite', async () => {
      orgsService.acceptInvite.mockResolvedValue({
        message: 'Account created and invitation accepted. Please sign in.',
      });
      const dto: any = {
        token: 'tok',
        firstName: 'A',
        lastName: 'B',
        password: 'pass',
      };
      await controller.acceptInvite(dto);
      expect(orgsService.acceptInvite).toHaveBeenCalledWith(
        'tok',
        'A',
        'B',
        'pass',
      );
    });
  });

  describe('getInvites', () => {
    it('throws when user has no org', () => {
      expect(() => controller.getInvites(userWithoutOrg(), {})).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to orgsService.getInvites', async () => {
      orgsService.getInvites.mockResolvedValue({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      await controller.getInvites(userWithOrg(), { page: 1, limit: 20 });
      expect(orgsService.getInvites).toHaveBeenCalledWith('org-1', {
        page: 1,
        limit: 20,
      });
    });
  });

  describe('cancelInvite', () => {
    it('throws when user has no org', () => {
      expect(() => controller.cancelInvite(userWithoutOrg(), 'inv-1')).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to orgsService.cancelInvite', async () => {
      orgsService.cancelInvite.mockResolvedValue({
        message: 'Invitation cancelled',
      });
      await controller.cancelInvite(userWithOrg(), 'inv-1');
      expect(orgsService.cancelInvite).toHaveBeenCalledWith('org-1', 'inv-1');
    });
  });

  describe('resendInvite', () => {
    it('delegates to orgsService.resendInvite', async () => {
      orgsService.resendInvite.mockResolvedValue({
        message: 'Invitation resent',
      });
      await controller.resendInvite(userWithOrg(), 'inv-1');
      expect(orgsService.resendInvite).toHaveBeenCalledWith(
        userWithOrg(),
        'inv-1',
      );
    });
  });

  describe('getMembers', () => {
    it('throws when user has no org', () => {
      expect(() => controller.getMembers(userWithoutOrg(), {})).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to orgsService.getMembers', async () => {
      orgsService.getMembers.mockResolvedValue({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      await controller.getMembers(userWithOrg(), { page: 1, limit: 20 });
      expect(orgsService.getMembers).toHaveBeenCalledWith('org-1', {
        page: 1,
        limit: 20,
      });
    });
  });

  describe('updateMemberRole', () => {
    it('throws when user has no org', () => {
      expect(() =>
        controller.updateMemberRole(userWithoutOrg(), 'm1', {}),
      ).toThrow(ForbiddenException);
    });

    it('delegates to orgsService.updateMemberRole', async () => {
      orgsService.updateMemberRole.mockResolvedValue({ id: 'm1' } as any);
      await controller.updateMemberRole(userWithOrg(), 'm1', { roleId: 'r1' });
      expect(orgsService.updateMemberRole).toHaveBeenCalledWith('org-1', 'm1', {
        roleId: 'r1',
      });
    });
  });

  describe('removeMember', () => {
    it('throws when user has no org', () => {
      expect(() => controller.removeMember(userWithoutOrg(), 'm1')).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to orgsService.removeMember', async () => {
      orgsService.removeMember.mockResolvedValue({ message: 'Member removed' });
      await controller.removeMember(userWithOrg(), 'm1');
      expect(orgsService.removeMember).toHaveBeenCalledWith('org-1', 'm1');
    });
  });
});
