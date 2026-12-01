import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { EmailService } from '@/modules/email/email.service';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';
import { PrismaService } from '@/prisma/prisma.service';
import {
  NotFoundException,
  ConflictException,
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed-password'),
}));

describe('UsersService', () => {
  let service: UsersService;
  let emailService: jest.Mocked<EmailService>;
  let userRepo: {
    findByEmail: jest.Mock;
    findMemberByIdInOrg: jest.Mock;
    findMembersPage: jest.Mock;
    findActiveInOrg: jest.Mock;
    createMember: jest.Mock;
    update: jest.Mock;
    updatePassword: jest.Mock;
    resetVerificationResend: jest.Mock;
    softDelete: jest.Mock;
  };
  let orgRepo: { getOwnerId: jest.Mock; findById: jest.Mock };
  let roleRepo: { findByName: jest.Mock; findById: jest.Mock };
  let verificationTokenRepo: { create: jest.Mock };
  let refreshTokenRepo: { revokeAllForUser: jest.Mock };
  let prisma: { user: { findUnique: jest.Mock; count: jest.Mock } };

  beforeEach(async () => {
    userRepo = {
      findByEmail: jest.fn(),
      findMemberByIdInOrg: jest.fn(),
      findMembersPage: jest.fn(),
      findActiveInOrg: jest.fn(),
      createMember: jest.fn(),
      update: jest.fn(),
      updatePassword: jest.fn().mockResolvedValue(undefined),
      resetVerificationResend: jest.fn().mockResolvedValue(undefined),
      softDelete: jest.fn().mockResolvedValue(undefined),
    };
    orgRepo = {
      getOwnerId: jest.fn(),
      findById: jest
        .fn()
        .mockResolvedValue({ id: 'org-1', ownerId: 'owner-id' }),
    };
    roleRepo = { findByName: jest.fn(), findById: jest.fn() };
    verificationTokenRepo = { create: jest.fn().mockResolvedValue({}) };
    refreshTokenRepo = {
      revokeAllForUser: jest.fn().mockResolvedValue(undefined),
    };
    prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          isActive: true,
          role: { name: 'organization_member' },
        }),
        count: jest.fn().mockResolvedValue(2),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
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
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    emailService = module.get(EmailService);
  });

  describe('findAll', () => {
    it('returns paginated users with isOwner flag', async () => {
      userRepo.findMembersPage.mockResolvedValue([[{ id: 'u1' }], 1]);
      orgRepo.getOwnerId.mockResolvedValue('u1');

      const result = await service.findAll('org-1', { page: 1, limit: 20 });

      expect(result.data[0].isOwner).toBe(true);
      expect(result.total).toBe(1);
    });

    it('uses default pagination when not provided', async () => {
      userRepo.findMembersPage.mockResolvedValue([[], 0]);
      orgRepo.getOwnerId.mockResolvedValue(null);

      const result = await service.findAll('org-1', {});
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
    });

    it('handles null ownerId when mapping isOwner', async () => {
      userRepo.findMembersPage.mockResolvedValue([[{ id: 'u1' }], 1]);
      orgRepo.getOwnerId.mockResolvedValue(null);

      const result = await service.findAll('org-1', { page: 1, limit: 20 });
      expect(result.data[0].isOwner).toBe(false);
    });

    it('passes search to repo', async () => {
      userRepo.findMembersPage.mockResolvedValue([[], 0]);
      orgRepo.getOwnerId.mockResolvedValue(null);

      await service.findAll('org-1', { page: 1, limit: 20, search: 'john' });

      expect(userRepo.findMembersPage).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({ search: 'john' }),
      );
    });
  });

  describe('findOne', () => {
    it('throws NotFoundException when user not in org', async () => {
      userRepo.findMemberByIdInOrg.mockResolvedValue(null);
      await expect(service.findOne('org-1', 'user-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns user when found in org', async () => {
      const user = { id: 'u1', email: 'a@b.com' };
      userRepo.findMemberByIdInOrg.mockResolvedValue(user);
      const result = await service.findOne('org-1', 'u1');
      expect(result).toEqual(user);
    });
  });

  describe('create', () => {
    const data = {
      email: 'new@test.com',
      firstName: 'Jane',
      lastName: 'Doe',
      password: 'pass123',
    };

    it('throws ConflictException when email already exists', async () => {
      userRepo.findByEmail.mockResolvedValue({ id: 'existing' });
      await expect(service.create('org-1', data)).rejects.toThrow(
        ConflictException,
      );
    });

    it('throws InternalServerErrorException when organization_member role is missing', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findByName.mockResolvedValue(null);
      await expect(service.create('org-1', data)).rejects.toThrow(
        InternalServerErrorException,
      );
      expect(userRepo.createMember).not.toHaveBeenCalled();
    });

    it('creates user with default org member role and sends verification email', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findByName.mockResolvedValue({ id: 'role-member' });
      const created = { id: 'u-new', email: data.email };
      userRepo.createMember.mockResolvedValue(created);

      const result = await service.create('org-1', data);
      expect(result).toEqual(created);
      expect(userRepo.createMember).toHaveBeenCalledWith(
        expect.objectContaining({
          roleId: 'role-member',
          emailVerified: false,
        }),
      );
      expect(verificationTokenRepo.create).toHaveBeenCalled();
      expect(emailService.sendVerificationEmail).toHaveBeenCalledWith(
        data.email,
        expect.any(String),
      );
    });

    it('uses provided roleId when specified', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      userRepo.createMember.mockResolvedValue({
        id: 'u-new',
        email: data.email,
      });

      roleRepo.findById.mockResolvedValue({
        id: 'custom-role',
        scope: 'ORGANIZATION',
      });

      await service.create('org-1', { ...data, roleId: 'custom-role' });
      expect(userRepo.createMember).toHaveBeenCalledWith(
        expect.objectContaining({ roleId: 'custom-role' }),
      );
    });

    it('rejects a platform-scoped roleId (no privilege escalation)', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findById.mockResolvedValue({
        id: 'platform-admin-role',
        scope: 'PLATFORM',
      });

      await expect(
        service.create('org-1', { ...data, roleId: 'platform-admin-role' }),
      ).rejects.toThrow(BadRequestException);
      expect(userRepo.createMember).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('throws NotFoundException when user not in org', async () => {
      userRepo.findActiveInOrg.mockResolvedValue(null);
      await expect(service.update('org-1', 'user-x', {})).rejects.toThrow(
        NotFoundException,
      );
    });

    it('throws BadRequestException when provided roleId has invalid scope', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      roleRepo.findById.mockResolvedValue({ id: 'r1', scope: 'PLATFORM' });
      await expect(
        service.update('org-1', 'u1', { roleId: 'r1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when role not found', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      roleRepo.findById.mockResolvedValue(null);
      await expect(
        service.update('org-1', 'u1', { roleId: 'r1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('updates user without role check when no roleId', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      userRepo.update.mockResolvedValue({ id: 'u1', firstName: 'Updated' });

      const result = await service.update('org-1', 'u1', {
        firstName: 'Updated',
      });
      expect(result).toEqual({ id: 'u1', firstName: 'Updated' });
      expect(roleRepo.findById).not.toHaveBeenCalled();
    });

    it('updates user when all checks pass', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      roleRepo.findById.mockResolvedValue({
        id: 'r1',
        scope: 'ORGANIZATION',
        name: 'organization_member',
      });
      prisma.user.findUnique.mockResolvedValue({
        isActive: true,
        role: { name: 'organization_member' },
      });
      userRepo.update.mockResolvedValue({ id: 'u1', firstName: 'Updated' });

      const result = await service.update('org-1', 'u1', {
        roleId: 'r1',
        firstName: 'Updated',
      });
      expect(result).toEqual({ id: 'u1', firstName: 'Updated' });
    });

    it('blocks changing owner role', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'u1' });
      await expect(
        service.update('org-1', 'u1', { roleId: 'r1' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks changing owner isActive', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'u1' });
      await expect(
        service.update('org-1', 'u1', { isActive: false }),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks demoting last admin', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      roleRepo.findById.mockResolvedValue({
        id: 'r-member',
        scope: 'ORGANIZATION',
        name: 'organization_member',
      });
      prisma.user.findUnique.mockResolvedValue({
        isActive: true,
        role: { name: 'organization_admin' },
      });
      prisma.user.count.mockResolvedValue(1);
      await expect(
        service.update('org-1', 'u1', { roleId: 'r-member' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('blocks deactivating last admin', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      prisma.user.findUnique.mockResolvedValue({
        isActive: true,
        role: { name: 'organization_admin' },
      });
      prisma.user.count.mockResolvedValue(1);
      await expect(
        service.update('org-1', 'u1', { isActive: false }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('remove', () => {
    it('throws NotFoundException when user not in org', async () => {
      userRepo.findActiveInOrg.mockResolvedValue(null);
      await expect(service.remove('org-1', 'user-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('blocks removing owner', async () => {
      orgRepo.findById.mockResolvedValue({ id: 'org-1', ownerId: 'u1' });
      await expect(service.remove('org-1', 'u1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('blocks removing last admin', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      prisma.user.findUnique.mockResolvedValue({
        isActive: true,
        role: { name: 'organization_admin' },
      });
      prisma.user.count.mockResolvedValue(1);
      await expect(service.remove('org-1', 'u1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deletes non-privileged user without last-admin check', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      prisma.user.findUnique.mockResolvedValue({
        isActive: true,
        role: { name: 'organization_member' },
      });
      const result = await service.remove('org-1', 'u1');
      expect(result.message).toBe('User removed');
      expect(userRepo.softDelete).toHaveBeenCalledWith('u1');
      expect(prisma.user.count).not.toHaveBeenCalled();
    });

    it('deletes admin when more than one admin exists', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });
      prisma.user.findUnique.mockResolvedValue({
        isActive: true,
        role: { name: 'organization_admin' },
      });
      prisma.user.count.mockResolvedValue(2);
      const result = await service.remove('org-1', 'u1');
      expect(result.message).toBe('User removed');
      expect(userRepo.softDelete).toHaveBeenCalledWith('u1');
    });
  });

  describe('resetPassword', () => {
    it('throws NotFoundException when user not in org', async () => {
      userRepo.findActiveInOrg.mockResolvedValue(null);
      await expect(
        service.resetPassword('org-1', 'user-x', 'newpass'),
      ).rejects.toThrow(NotFoundException);
    });

    it('hashes and updates password', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });

      const result = await service.resetPassword('org-1', 'u1', 'newpass');
      expect(result.message).toBe('Password reset successfully');
      expect(userRepo.updatePassword).toHaveBeenCalledWith(
        'u1',
        'hashed-password',
      );
    });

    it('revokes all active refresh tokens after password reset', async () => {
      userRepo.findActiveInOrg.mockResolvedValue({ id: 'u1' });

      await service.resetPassword('org-1', 'u1', 'newpass');
      expect(refreshTokenRepo.revokeAllForUser).toHaveBeenCalledWith('u1');
    });
  });
});
