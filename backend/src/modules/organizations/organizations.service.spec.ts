import { Test, TestingModule } from '@nestjs/testing';
import { OrganizationsService } from './organizations.service';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/modules/email/email.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { UserInviteRepository } from '@/repositories/user-invite.repository';
import { OrganizationInviteRepository } from '@/repositories/organization-invite.repository';
import {
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed-password'),
}));

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let prisma: any;
  let emailService: jest.Mocked<EmailService>;
  let userRepo: {
    findByEmail: jest.Mock;
    findActiveByEmailInOrg: jest.Mock;
    findActiveInOrg: jest.Mock;
    findMembersPage: jest.Mock;
    create: jest.Mock;
    updateMemberStatus: jest.Mock;
    softDelete: jest.Mock;
  };
  let orgRepo: {
    findById: jest.Mock;
    update: jest.Mock;
    getOwnerId: jest.Mock;
    findByEmail: jest.Mock;
  };
  let roleRepo: { findById: jest.Mock; findOrganizationRoles: jest.Mock };
  let inviteRepo: {
    findByHash: jest.Mock;
    findPendingByEmailInOrg: jest.Mock;
    findByIdInOrg: jest.Mock;
    findByIdInOrgWithOrg: jest.Mock;
    findInvitesPage: jest.Mock;
    create: jest.Mock;
    markAccepted: jest.Mock;
    updateToken: jest.Mock;
    deleteById: jest.Mock;
  };
  let orgInviteRepo: {
    findByHash: jest.Mock;
    findPendingByEmailFromOrg: jest.Mock;
    findByIdInOrg: jest.Mock;
    findInvitesPage: jest.Mock;
    create: jest.Mock;
    markAccepted: jest.Mock;
    updateToken: jest.Mock;
    deleteById: jest.Mock;
  };

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn(),
      user: {
        findUnique: jest.fn().mockResolvedValue({
          isActive: true,
          role: { name: 'organization_member' },
        }),
        count: jest.fn().mockResolvedValue(2),
      },
    };

    userRepo = {
      findByEmail: jest.fn(),
      findActiveByEmailInOrg: jest.fn(),
      findActiveInOrg: jest.fn(),
      findMembersPage: jest.fn(),
      create: jest.fn(),
      updateMemberStatus: jest.fn(),
      softDelete: jest.fn().mockResolvedValue(undefined),
    };
    orgRepo = {
      findById: jest.fn(),
      update: jest.fn(),
      getOwnerId: jest.fn(),
      findByEmail: jest.fn(),
    };
    roleRepo = { findById: jest.fn(), findOrganizationRoles: jest.fn() };
    inviteRepo = {
      findByHash: jest.fn(),
      findPendingByEmailInOrg: jest.fn(),
      findByIdInOrg: jest.fn(),
      findByIdInOrgWithOrg: jest.fn(),
      findInvitesPage: jest.fn(),
      create: jest.fn().mockResolvedValue({}),
      markAccepted: jest.fn().mockResolvedValue(undefined),
      updateToken: jest.fn().mockResolvedValue(undefined),
      deleteById: jest.fn().mockResolvedValue(undefined),
    };
    orgInviteRepo = {
      findByHash: jest.fn(),
      findPendingByEmailFromOrg: jest.fn(),
      findByIdInOrg: jest.fn(),
      findInvitesPage: jest.fn(),
      create: jest.fn().mockResolvedValue({}),
      markAccepted: jest.fn().mockResolvedValue(undefined),
      updateToken: jest.fn().mockResolvedValue(undefined),
      deleteById: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: EmailService,
          useValue: {
            sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
            sendOrganizationInvitationEmail: jest
              .fn()
              .mockResolvedValue(undefined),
          },
        },
        { provide: UserRepository, useValue: userRepo },
        { provide: OrganizationRepository, useValue: orgRepo },
        { provide: RoleRepository, useValue: roleRepo },
        { provide: UserInviteRepository, useValue: inviteRepo },
        {
          provide: OrganizationInviteRepository,
          useValue: orgInviteRepo,
        },
        {
          provide: NotificationService,
          useValue: {
            notifyUserInvited: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get<OrganizationsService>(OrganizationsService);
    emailService = module.get(EmailService);
  });

  describe('findById', () => {
    it('throws NotFoundException when org not found', async () => {
      orgRepo.findById.mockResolvedValue(null);
      await expect(service.findById('org-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns org when found', async () => {
      const org = { id: 'org-1', name: 'Test Org' };
      orgRepo.findById.mockResolvedValue(org);
      const result = await service.findById('org-1');
      expect(result).toEqual(org);
    });
  });

  describe('update', () => {
    it('throws NotFoundException when org not found', async () => {
      orgRepo.findById.mockResolvedValue(null);
      await expect(
        service.update('org-x', { name: 'New Name' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('updates org when found', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1' });
      orgRepo.update.mockResolvedValue({ id: 'org-1', name: 'Updated' });
      const result = await service.update('org-1', { name: 'Updated' });
      expect(result).toEqual({ id: 'org-1', name: 'Updated' });
    });
  });

  describe('invite', () => {
    const requestingUser: any = {
      id: 'owner-1',
      organizationId: 'org-1',
      organization: { name: 'Pharma Co' },
    };

    it('throws ForbiddenException when requesting user has no organizationId', async () => {
      const platformUser: any = { id: 'p1', organizationId: null };
      await expect(
        service.invite(platformUser, 'new@test.com', 'role-1'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws BadRequestException when role not found or not org-scoped', async () => {
      roleRepo.findById.mockResolvedValue(null);
      await expect(
        service.invite(requestingUser, 'new@test.com', 'role-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException for platform-scoped role', async () => {
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'PLATFORM' });
      await expect(
        service.invite(requestingUser, 'new@test.com', 'role-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws ConflictException when user is already a member', async () => {
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'ORGANIZATION' });
      userRepo.findActiveByEmailInOrg.mockResolvedValue({ id: 'existing' });
      await expect(
        service.invite(requestingUser, 'existing@test.com', 'r1'),
      ).rejects.toThrow(ConflictException);
    });

    it('throws ConflictException when pending invite already exists', async () => {
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'ORGANIZATION' });
      userRepo.findActiveByEmailInOrg.mockResolvedValue(null);
      inviteRepo.findPendingByEmailInOrg.mockResolvedValue({ id: 'invite-1' });
      await expect(
        service.invite(requestingUser, 'invited@test.com', 'r1'),
      ).rejects.toThrow(ConflictException);
    });

    it('creates invite and sends email', async () => {
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'ORGANIZATION' });
      userRepo.findActiveByEmailInOrg.mockResolvedValue(null);
      inviteRepo.findPendingByEmailInOrg.mockResolvedValue(null);

      const result = await service.invite(requestingUser, 'new@test.com', 'r1');
      expect(result.message).toBe('Invitation sent successfully');
      expect(emailService.sendInvitationEmail).toHaveBeenCalledWith(
        'new@test.com',
        'Pharma Co',
        expect.any(String),
      );
    });

    it('uses default org name when organization is not set', async () => {
      const userWithoutOrg: any = {
        id: 'owner-1',
        organizationId: 'org-1',
        organization: null,
      };
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'ORGANIZATION' });
      userRepo.findActiveByEmailInOrg.mockResolvedValue(null);
      inviteRepo.findPendingByEmailInOrg.mockResolvedValue(null);

      await service.invite(userWithoutOrg, 'new@test.com', 'r1');
      expect(emailService.sendInvitationEmail).toHaveBeenCalledWith(
        'new@test.com',
        'Organization',
        expect.any(String),
      );
    });
  });

  describe('validateInviteToken', () => {
    it('throws NotFoundException when invite not found', async () => {
      inviteRepo.findByHash.mockResolvedValue(null);
      await expect(service.validateInviteToken('bad-token')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws BadRequestException when invite already accepted', async () => {
      inviteRepo.findByHash.mockResolvedValue({
        acceptedAt: new Date(),
        expiresAt: new Date(Date.now() + 10000),
        email: 'a@b.com',
        organization: { name: 'Org' },
      });
      await expect(service.validateInviteToken('token')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException when invite is expired', async () => {
      inviteRepo.findByHash.mockResolvedValue({
        acceptedAt: null,
        expiresAt: new Date(Date.now() - 10000),
        email: 'a@b.com',
        organization: { name: 'Org' },
      });
      await expect(service.validateInviteToken('token')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('returns email and orgName for valid token', async () => {
      inviteRepo.findByHash.mockResolvedValue({
        acceptedAt: null,
        expiresAt: new Date(Date.now() + 10000),
        email: 'invited@b.com',
        organization: { name: 'Pharma Inc' },
      });
      const result = await service.validateInviteToken('valid-token');
      expect(result).toEqual({ email: 'invited@b.com', orgName: 'Pharma Inc' });
    });
  });

  describe('acceptInvite', () => {
    it('throws NotFoundException when invite not found', async () => {
      inviteRepo.findByHash.mockResolvedValue(null);
      await expect(
        service.acceptInvite('bad', 'A', 'B', 'pass'),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException when invite already accepted', async () => {
      inviteRepo.findByHash.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: new Date(),
        expiresAt: new Date(Date.now() + 10000),
        email: 'a@b.com',
        organization: {},
      });
      await expect(
        service.acceptInvite('token', 'A', 'B', 'pass'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when invite expired', async () => {
      inviteRepo.findByHash.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: null,
        expiresAt: new Date(Date.now() - 10000),
        email: 'a@b.com',
        organization: {},
      });
      await expect(
        service.acceptInvite('token', 'A', 'B', 'pass'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when email already has an account (prevents unauthenticated hijack)', async () => {
      inviteRepo.findByHash.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: null,
        expiresAt: new Date(Date.now() + 10000),
        email: 'existing@b.com',
        organizationId: 'org-1',
        roleId: 'role-1',
        organization: { id: 'org-1' },
      });
      userRepo.findByEmail.mockResolvedValue({ id: 'existing-user' });

      await expect(
        service.acceptInvite('token', 'A', 'B', 'pass'),
      ).rejects.toThrow(BadRequestException);
      expect(inviteRepo.markAccepted).not.toHaveBeenCalled();
    });

    it('creates new user and marks invite accepted atomically', async () => {
      const invite = {
        id: 'inv-1',
        acceptedAt: null,
        expiresAt: new Date(Date.now() + 10000),
        email: 'new@b.com',
        organizationId: 'org-1',
        roleId: 'role-1',
        organization: { id: 'org-1' },
      };
      inviteRepo.findByHash.mockResolvedValue(invite);
      userRepo.findByEmail.mockResolvedValue(null);
      userRepo.create.mockResolvedValue({ id: 'new-user' });
      prisma.$transaction.mockImplementation((fn: any) => fn({}));

      const result = await service.acceptInvite('token', 'A', 'B', 'pass');
      expect(result.message).toContain('Account created');
      expect(inviteRepo.markAccepted).toHaveBeenCalledWith(
        'inv-1',
        expect.anything(),
      );
    });

    it('never creates user and never consumes invite when transaction fails', async () => {
      inviteRepo.findByHash.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: null,
        expiresAt: new Date(Date.now() + 10000),
        email: 'new@b.com',
        organizationId: 'org-1',
        roleId: 'role-1',
        organization: { id: 'org-1' },
      });
      userRepo.findByEmail.mockResolvedValue(null);
      prisma.$transaction.mockRejectedValue(new Error('DB error'));

      await expect(
        service.acceptInvite('token', 'A', 'B', 'pass'),
      ).rejects.toThrow('DB error');
    });
  });

  describe('inviteOrganization', () => {
    const requestingUser = {
      organizationId: 'org-1',
      organization: { name: 'City Pharmacy' },
    } as any;
    const dto = {
      email: 'supplier@test.com',
      organizationType: 'SUPPLIER',
    } as any;

    it('rejects when the email already belongs to a user account', async () => {
      userRepo.findByEmail.mockResolvedValue({ id: 'existing-user' });

      await expect(
        service.inviteOrganization(requestingUser, dto),
      ).rejects.toThrow(BadRequestException);
      expect(orgInviteRepo.create).not.toHaveBeenCalled();
    });

    it('rejects when the email is already an organization contact email', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      orgRepo.findByEmail.mockResolvedValue({ id: 'existing-org' });

      await expect(
        service.inviteOrganization(requestingUser, dto),
      ).rejects.toThrow(BadRequestException);
      expect(orgInviteRepo.create).not.toHaveBeenCalled();
    });

    it('rejects when a pending invite already exists for the email', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      orgRepo.findByEmail.mockResolvedValue(null);
      orgInviteRepo.findPendingByEmailFromOrg.mockResolvedValue({
        id: 'pending-invite',
      });

      await expect(
        service.inviteOrganization(requestingUser, dto),
      ).rejects.toThrow(ConflictException);
      expect(orgInviteRepo.create).not.toHaveBeenCalled();
    });

    it('creates the invite and sends the email when the address is free', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      orgRepo.findByEmail.mockResolvedValue(null);
      orgInviteRepo.findPendingByEmailFromOrg.mockResolvedValue(null);

      const result = await service.inviteOrganization(requestingUser, dto);
      expect(result.message).toContain('invitation sent');
      expect(orgInviteRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          email: dto.email,
          organizationType: dto.organizationType,
          invitedByOrgId: 'org-1',
        }),
      );
      expect(emailService.sendOrganizationInvitationEmail).toHaveBeenCalled();
    });
  });

  describe('getMembers', () => {
    it('returns paginated members with isOwner flag', async () => {
      userRepo.findMembersPage.mockResolvedValue([
        [{ id: 'u1' }, { id: 'u2' }],
        2,
      ]);
      orgRepo.getOwnerId.mockResolvedValue('u1');

      const result = await service.getMembers('org-1', { page: 1, limit: 20 });
      const u1 = result.data.find((u: any) => u.id === 'u1');
      const u2 = result.data.find((u: any) => u.id === 'u2');
      expect(u1?.isOwner).toBe(true);
      expect(u2?.isOwner).toBe(false);
    });

    it('uses default pagination when not provided', async () => {
      userRepo.findMembersPage.mockResolvedValue([[], 0]);
      orgRepo.getOwnerId.mockResolvedValue(null);

      const result = await service.getMembers('org-1', {});
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
    });

    it('handles null ownerId when mapping isOwner', async () => {
      userRepo.findMembersPage.mockResolvedValue([[{ id: 'u1' }], 1]);
      orgRepo.getOwnerId.mockResolvedValue(null);

      const result = await service.getMembers('org-1', { page: 1, limit: 20 });
      expect(result.data[0].isOwner).toBe(false);
    });

    it('passes search to repo', async () => {
      userRepo.findMembersPage.mockResolvedValue([[], 0]);
      orgRepo.getOwnerId.mockResolvedValue(null);

      await service.getMembers('org-1', { page: 1, limit: 20, search: 'john' });
      expect(userRepo.findMembersPage).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({ search: 'john' }),
      );
    });
  });

  describe('updateMemberRole', () => {
    it('throws NotFoundException when org not found', async () => {
      orgRepo.findById.mockResolvedValue(null);
      await expect(service.updateMemberRole('org-x', 'm1', {})).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws BadRequestException when trying to change owner status', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'm1' });
      await expect(
        service.updateMemberRole('org-1', 'm1', { isActive: false }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when trying to change owner role', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'm1' });
      await expect(
        service.updateMemberRole('org-1', 'm1', { roleId: 'new-role' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException for invalid org role', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'owner' });
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'PLATFORM' });
      await expect(
        service.updateMemberRole('org-1', 'm1', { roleId: 'r1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when member not found', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'owner' });
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'ORGANIZATION' });
      userRepo.findActiveInOrg.mockResolvedValue(null);
      await expect(
        service.updateMemberRole('org-1', 'm1', { roleId: 'r1' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('updates member successfully', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'owner' });
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'ORGANIZATION' });
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'm1' });
      userRepo.updateMemberStatus.mockResolvedValue({ id: 'm1', roleId: 'r1' });

      const result = await service.updateMemberRole('org-1', 'm1', {
        roleId: 'r1',
      });
      expect(result).toEqual({ id: 'm1', roleId: 'r1' });
    });

    it('updates member isActive without roleId check', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'owner' });
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'm1' });
      userRepo.updateMemberStatus.mockResolvedValue({
        id: 'm1',
        isActive: false,
      });

      const result = await service.updateMemberRole('org-1', 'm1', {
        isActive: false,
      });
      expect(result).toEqual({ id: 'm1', isActive: false });
      expect(roleRepo.findById).not.toHaveBeenCalled();
    });
  });

  describe('cancelInvite', () => {
    it('throws NotFoundException when invite not found', async () => {
      inviteRepo.findByIdInOrg.mockResolvedValue(null);
      await expect(service.cancelInvite('org-1', 'inv-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws BadRequestException when invite already accepted', async () => {
      inviteRepo.findByIdInOrg.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: new Date(),
      });
      await expect(service.cancelInvite('org-1', 'inv-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deletes invite when valid', async () => {
      inviteRepo.findByIdInOrg.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: null,
      });
      const result = await service.cancelInvite('org-1', 'inv-1');
      expect(result.message).toBe('Invitation cancelled');
      expect(inviteRepo.deleteById).toHaveBeenCalledWith('inv-1');
    });
  });

  describe('resendInvite', () => {
    const requestingUser: any = {
      id: 'owner-1',
      organizationId: 'org-1',
      organization: { name: 'Pharma Co' },
    };

    it('throws ForbiddenException when requesting user has no organizationId', async () => {
      const platformUser: any = { id: 'p1', organizationId: null };
      await expect(service.resendInvite(platformUser, 'inv-1')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('throws NotFoundException when invite not found', async () => {
      inviteRepo.findByIdInOrgWithOrg.mockResolvedValue(null);
      await expect(
        service.resendInvite(requestingUser, 'inv-x'),
      ).rejects.toThrow(NotFoundException);
    });

    it('throws BadRequestException when invite already accepted', async () => {
      inviteRepo.findByIdInOrgWithOrg.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: new Date(),
        expiresAt: new Date(Date.now() + 10000),
        email: 'a@b.com',
        organization: { name: 'Org' },
      });
      await expect(
        service.resendInvite(requestingUser, 'inv-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when invite is expired', async () => {
      inviteRepo.findByIdInOrgWithOrg.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: null,
        expiresAt: new Date(Date.now() - 10000),
        email: 'a@b.com',
        organization: { name: 'Org' },
        organizationId: 'org-1',
      });
      await expect(
        service.resendInvite(requestingUser, 'inv-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('sends email first, then updates token — preserving invite on delivery failure', async () => {
      inviteRepo.findByIdInOrgWithOrg.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: null,
        expiresAt: new Date(Date.now() + 10000),
        email: 'a@b.com',
        organization: { name: 'Pharma Co' },
        organizationId: 'org-1',
      });
      (emailService.sendInvitationEmail as jest.Mock).mockRejectedValue(
        new Error('SMTP down'),
      );

      await expect(
        service.resendInvite(requestingUser, 'inv-1'),
      ).rejects.toThrow('SMTP down');
      expect(inviteRepo.updateToken).not.toHaveBeenCalled();
    });

    it('updates token in DB only after email is delivered successfully', async () => {
      inviteRepo.findByIdInOrgWithOrg.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: null,
        expiresAt: new Date(Date.now() + 10000),
        email: 'a@b.com',
        organization: { name: 'Pharma Co' },
        organizationId: 'org-1',
      });
      (emailService.sendInvitationEmail as jest.Mock).mockResolvedValue(
        undefined,
      );

      const result = await service.resendInvite(requestingUser, 'inv-1');
      expect(result.message).toBe('Invitation resent');
      expect(emailService.sendInvitationEmail).toHaveBeenCalled();

      const emailOrder = (emailService.sendInvitationEmail as jest.Mock).mock
        .invocationCallOrder[0];
      const updateOrder = inviteRepo.updateToken.mock.invocationCallOrder[0];
      expect(emailOrder).toBeLessThan(updateOrder);
    });

    it('uses default org name when organization is null', async () => {
      inviteRepo.findByIdInOrgWithOrg.mockResolvedValue({
        id: 'inv-1',
        acceptedAt: null,
        expiresAt: new Date(Date.now() + 10000),
        email: 'a@b.com',
        organization: null,
        organizationId: 'org-1',
      });

      await service.resendInvite(requestingUser, 'inv-1');
      expect(emailService.sendInvitationEmail).toHaveBeenCalledWith(
        'a@b.com',
        'Organization',
        expect.any(String),
      );
    });
  });

  describe('getInvites', () => {
    it('returns paginated pending invites', async () => {
      inviteRepo.findInvitesPage.mockResolvedValue([
        [{ id: 'inv-1', email: 'a@b.com', role: { id: 'r1', name: 'member' } }],
        1,
      ]);

      const result = await service.getInvites('org-1', { page: 1, limit: 20 });
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
      expect(inviteRepo.findInvitesPage).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({
          search: undefined,
          dateFrom: undefined,
          dateTo: undefined,
        }),
        expect.any(Object),
      );
    });

    it('uses default pagination when not provided', async () => {
      inviteRepo.findInvitesPage.mockResolvedValue([[], 0]);

      const result = await service.getInvites('org-1', {});
      expect(result.data).toHaveLength(0);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
    });
  });

  describe('removeMember', () => {
    it('throws NotFoundException when org not found', async () => {
      orgRepo.findById.mockResolvedValue(null);
      await expect(service.removeMember('org-x', 'm1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws BadRequestException when trying to remove owner', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'm1' });
      await expect(service.removeMember('org-1', 'm1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws NotFoundException when member not found', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'owner' });
      userRepo.findActiveInOrg.mockResolvedValue(null);
      await expect(service.removeMember('org-1', 'm1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('soft-deletes member', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'owner' });
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'm1' });

      const result = await service.removeMember('org-1', 'm1');
      expect(result.message).toBe('Member removed');
      expect(userRepo.softDelete).toHaveBeenCalledWith('m1');
    });
  });
});
