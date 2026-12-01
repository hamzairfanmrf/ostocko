import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { UserRepository } from './user.repository';

describe('UserRepository', () => {
  let repo: UserRepository;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [UserRepository, { provide: PrismaService, useValue: prisma }],
    }).compile();

    repo = module.get(UserRepository);
  });

  describe('findById', () => {
    it('returns user without deletedAt filter', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(repo.findById('u1')).resolves.toEqual({ id: 'u1' });
    });

    it('returns null when not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(repo.findById('u1')).resolves.toBeNull();
    });
  });

  describe('findByEmail', () => {
    it('returns user by email without deletedAt filter', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'a@b.com' });
      await expect(repo.findByEmail('a@b.com')).resolves.toEqual({
        id: 'u1',
        email: 'a@b.com',
      });
    });
  });

  describe('findActiveByEmail', () => {
    it('returns active user with org and role', async () => {
      const user = { id: 'u1', organization: {}, role: {} };
      prisma.user.findUnique.mockResolvedValue(user);
      await expect(repo.findActiveByEmail('a@b.com')).resolves.toEqual(user);
    });

    it('filters by userType when provided', async () => {
      await repo.findActiveByEmail('a@b.com', 'PHARMACY' as any);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'a@b.com', deletedAt: null, userType: 'PHARMACY' },
        include: { organization: true, role: true },
      });
    });
  });

  describe('findActiveById', () => {
    it('returns active user by id', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u1' });
      await expect(repo.findActiveById('u1')).resolves.toEqual({ id: 'u1' });
    });
  });

  describe('findActiveByIdWithProfile', () => {
    it('returns active user with full profile', async () => {
      const user = { id: 'u1', organization: {}, role: {} };
      prisma.user.findUnique.mockResolvedValue(user);
      await expect(repo.findActiveByIdWithProfile('u1')).resolves.toEqual(user);
    });
  });

  describe('findActiveInOrg', () => {
    it('returns active user scoped to org', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
      await expect(repo.findActiveInOrg('u1', 'org1')).resolves.toEqual({
        id: 'u1',
      });
    });
  });

  describe('findMemberByIdInOrg', () => {
    it('returns member detail in org', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
      await expect(repo.findMemberByIdInOrg('u1', 'org1')).resolves.toEqual({
        id: 'u1',
      });
    });
  });

  describe('findActiveByEmailInOrg', () => {
    it('returns active user by email in org', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
      await expect(
        repo.findActiveByEmailInOrg('a@b.com', 'org1'),
      ).resolves.toEqual({ id: 'u1' });
    });
  });

  describe('findActiveInOrgAny', () => {
    it('finds any user by email', async () => {
      prisma.user.findFirst.mockResolvedValue({ id: 'u1' });
      await expect(repo.findActiveInOrgAny('a@b.com')).resolves.toEqual({
        id: 'u1',
      });
    });
  });

  describe('findOrgAdmins', () => {
    it('returns active org admins', async () => {
      const admins = [{ id: 'u1', email: 'a@b.com', firstName: 'A' }];
      prisma.user.findMany.mockResolvedValue(admins);
      await expect(repo.findOrgAdmins('org1')).resolves.toEqual(admins);
      expect(prisma.user.findMany).toHaveBeenCalledWith({
        where: {
          organizationId: 'org1',
          deletedAt: null,
          isActive: true,
          role: { name: 'organization_admin' },
        },
        select: { id: true, email: true, firstName: true },
      });
    });
  });

  describe('findMembersPage', () => {
    it('returns paginated members', async () => {
      prisma.user.findMany.mockResolvedValue([{ id: 'u1', role: {} }]);
      prisma.user.count.mockResolvedValue(1);
      const [rows, total] = await repo.findMembersPage('org1', {
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 10,
      });
      expect(rows).toEqual([{ id: 'u1', role: {} }]);
      expect(total).toBe(1);
    });

    it('applies search filter', async () => {
      await repo.findMembersPage('org1', {
        search: 'john',
        orderBy: { createdAt: 'desc' },
        skip: 0,
        take: 10,
      });
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.arrayContaining([
              { firstName: { contains: 'john', mode: 'insensitive' } },
            ]),
          }),
        }),
      );
    });
  });

  describe('findUsersAdminPage', () => {
    it('returns paginated admin users', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', role: {}, organization: {} },
      ]);
      prisma.user.count.mockResolvedValue(1);
      const [rows, total] = await repo.findUsersAdminPage(
        {},
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 10 },
      );
      expect(rows).toEqual([{ id: 'u1', role: {}, organization: {} }]);
      expect(total).toBe(1);
    });
  });

  describe('findByIdForAdmin', () => {
    it('returns admin user detail', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'u1',
        role: {},
        organization: {},
      });
      await expect(repo.findByIdForAdmin('u1')).resolves.toEqual({
        id: 'u1',
        role: {},
        organization: {},
      });
    });
  });

  describe('create', () => {
    it('creates a user', async () => {
      const data = {
        email: 'a@b.com',
        passwordHash: 'hash',
        firstName: 'John',
        lastName: 'Doe',
        userType: 'ORGANIZATION',
      } as const;
      prisma.user.create.mockResolvedValue({ id: 'u1' });
      await expect(repo.create(data)).resolves.toEqual({ id: 'u1' });
      expect(prisma.user.create).toHaveBeenCalledWith({ data });
    });
  });

  describe('createMember', () => {
    it('creates a member with select projection', async () => {
      prisma.user.create.mockResolvedValue({ id: 'u1', role: {} });
      const data = {
        email: 'a@b.com',
        passwordHash: 'hash',
        firstName: 'A',
        lastName: 'B',
        userType: 'PHARMACY' as any,
        emailVerified: true,
        isActive: true,
      };
      await expect(repo.createMember(data)).resolves.toEqual({
        id: 'u1',
        role: {},
      });
    });
  });

  describe('update', () => {
    it('updates user fields', async () => {
      prisma.user.update.mockResolvedValue({ id: 'u1' });
      await repo.update('u1', { firstName: 'New' });
    });
  });

  describe('updateMemberStatus', () => {
    it('updates role/isActive', async () => {
      prisma.user.update.mockResolvedValue({ id: 'u1', role: {} });
      await repo.updateMemberStatus('u1', { isActive: false });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { isActive: false },
        select: expect.any(Object),
      });
    });
  });

  describe('updateProfile', () => {
    it('updates first/last name', async () => {
      prisma.user.update.mockResolvedValue({ id: 'u1' });
      await repo.updateProfile('u1', { firstName: 'New' });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { firstName: 'New' },
        select: expect.any(Object),
      });
    });
  });

  describe('touchLastLogin', () => {
    it('updates lastLoginAt', async () => {
      await repo.touchLastLogin('u1');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { lastLoginAt: expect.any(Date) },
      });
    });
  });

  describe('updatePassword', () => {
    it('updates password hash', async () => {
      await repo.updatePassword('u1', 'newhash');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { passwordHash: 'newhash' },
      });
    });
  });

  describe('setEmailVerified', () => {
    it('sets emailVerified to true', async () => {
      await repo.setEmailVerified('u1');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { emailVerified: true },
      });
    });
  });

  describe('softDelete', () => {
    it('sets deletedAt', async () => {
      await repo.softDelete('u1');
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { deletedAt: expect.any(Date) },
      });
    });
  });
});
