import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { UserInviteRepository } from './user-invite.repository';

describe('UserInviteRepository', () => {
  let repo: UserInviteRepository;
  let prisma: {
    userInvite: {
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      findMany: jest.Mock;
      count: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      userInvite: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserInviteRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(UserInviteRepository);
  });

  describe('findPendingByEmailInOrg', () => {
    it('returns null when no pending invite', async () => {
      prisma.userInvite.findFirst.mockResolvedValue(null);
      await expect(
        repo.findPendingByEmailInOrg('a@b.com', 'org1'),
      ).resolves.toBeNull();
    });

    it('filters by email, org, not accepted, not expired', async () => {
      const invite = { id: 'i1' };
      prisma.userInvite.findFirst.mockResolvedValue(invite);
      const result = await repo.findPendingByEmailInOrg('a@b.com', 'org1');
      expect(result).toEqual(invite);
      expect(prisma.userInvite.findFirst).toHaveBeenCalledWith({
        where: {
          email: 'a@b.com',
          organizationId: 'org1',
          acceptedAt: null,
          expiresAt: { gt: expect.any(Date) },
        },
      });
    });
  });

  describe('findByHash', () => {
    it('returns null when not found', async () => {
      prisma.userInvite.findUnique.mockResolvedValue(null);
      await expect(repo.findByHash('hash')).resolves.toBeNull();
    });

    it('returns invite with organization', async () => {
      const invite = { id: 'i1', organization: { name: 'Org' } };
      prisma.userInvite.findUnique.mockResolvedValue(invite);
      await expect(repo.findByHash('hash')).resolves.toEqual(invite);
    });
  });

  describe('findByIdInOrg', () => {
    it('returns invite scoped to org', async () => {
      prisma.userInvite.findFirst.mockResolvedValue({ id: 'i1' });
      await expect(repo.findByIdInOrg('i1', 'org1')).resolves.toEqual({
        id: 'i1',
      });
    });
  });

  describe('findByIdInOrgWithOrg', () => {
    it('returns invite with org', async () => {
      prisma.userInvite.findFirst.mockResolvedValue({
        id: 'i1',
        organization: {},
      });
      await expect(repo.findByIdInOrgWithOrg('i1', 'org1')).resolves.toEqual({
        id: 'i1',
        organization: {},
      });
    });
  });

  describe('findInvitesPage', () => {
    it('returns paginated invites', async () => {
      const rows = [
        {
          id: 'i1',
          email: 'a@b.com',
          expiresAt: new Date(),
          createdAt: new Date(),
          role: null,
        },
      ];
      prisma.userInvite.findMany.mockResolvedValue(rows);
      prisma.userInvite.count.mockResolvedValue(1);
      const [data, total] = await repo.findInvitesPage(
        'org1',
        {},
        { orderBy: { createdAt: 'desc' }, skip: 0, take: 10 },
      );
      expect(data).toEqual(rows);
      expect(total).toBe(1);
    });
  });

  describe('create', () => {
    it('creates an invite', async () => {
      const data = {
        email: 'a@b.com',
        roleId: 'r1',
        tokenHash: 'hash',
        organizationId: 'org1',
        expiresAt: new Date(),
      };
      prisma.userInvite.create.mockResolvedValue({ id: 'i1', ...data });
      await expect(repo.create(data)).resolves.toEqual({ id: 'i1', ...data });
    });
  });

  describe('markAccepted', () => {
    it('stamps acceptedAt', async () => {
      await repo.markAccepted('i1');
      expect(prisma.userInvite.update).toHaveBeenCalledWith({
        where: { id: 'i1' },
        data: { acceptedAt: expect.any(Date) },
      });
    });
  });

  describe('updateToken', () => {
    it('updates token hash and expiry', async () => {
      await repo.updateToken('i1', { tokenHash: 'new', expiresAt: new Date() });
      expect(prisma.userInvite.update).toHaveBeenCalledWith({
        where: { id: 'i1' },
        data: { tokenHash: 'new', expiresAt: expect.any(Date) },
      });
    });
  });

  describe('deleteById', () => {
    it('hard-deletes an invite', async () => {
      await repo.deleteById('i1');
      expect(prisma.userInvite.delete).toHaveBeenCalledWith({
        where: { id: 'i1' },
      });
    });
  });
});
