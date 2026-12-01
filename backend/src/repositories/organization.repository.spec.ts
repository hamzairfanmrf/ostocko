import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { OrganizationRepository } from './organization.repository';

describe('OrganizationRepository', () => {
  let repo: OrganizationRepository;
  let prisma: {
    organization: {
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
      organization: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizationRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(OrganizationRepository);
  });

  describe('findById', () => {
    it('returns null when not found', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);
      await expect(repo.findById('org1')).resolves.toBeNull();
    });

    it('returns org with owner projection', async () => {
      const org = { id: 'org1', owner: { id: 'u1' } };
      prisma.organization.findUnique.mockResolvedValue(org);
      await expect(repo.findById('org1')).resolves.toEqual(org);
    });
  });

  describe('findByIdForAdmin', () => {
    it('returns org with admin include', async () => {
      const org = { id: 'org1', _count: { members: 5 } };
      prisma.organization.findUnique.mockResolvedValue(org);
      await expect(repo.findByIdForAdmin('org1')).resolves.toEqual(org);
    });
  });

  describe('findAnyById', () => {
    it('finds org without deletedAt filter', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org1' });
      await expect(repo.findAnyById('org1')).resolves.toEqual({ id: 'org1' });
      expect(prisma.organization.findUnique).toHaveBeenCalledWith({
        where: { id: 'org1' },
      });
    });
  });

  describe('findByEmail', () => {
    it('returns null when no org uses the email', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);
      await expect(repo.findByEmail('a@b.com')).resolves.toBeNull();
    });

    it('finds org by contact email', async () => {
      prisma.organization.findUnique.mockResolvedValue({ id: 'org1' });
      await expect(repo.findByEmail('a@b.com')).resolves.toEqual({
        id: 'org1',
      });
      expect(prisma.organization.findUnique).toHaveBeenCalledWith({
        where: { email: 'a@b.com' },
      });
    });
  });

  describe('findActiveSuppliers', () => {
    it('returns active supplier orgs', async () => {
      prisma.organization.findMany.mockResolvedValue([
        { id: 's1', name: 'Supplier' },
      ]);
      const result = await repo.findActiveSuppliers();
      expect(result).toEqual([{ id: 's1', name: 'Supplier' }]);
      expect(prisma.organization.findMany).toHaveBeenCalledWith({
        where: { type: 'SUPPLIER', status: 'ACTIVE', deletedAt: null },
        select: {
          id: true,
          name: true,
          email: true,
          city: true,
          country: true,
          logoUrl: true,
        },
        orderBy: { name: 'asc' },
      });
    });
  });

  describe('findActiveSuppliersInScope', () => {
    it('scopes suppliers to the pharmacy location with discovery OR clause', async () => {
      prisma.organization.findFirst.mockResolvedValue({
        id: 'pharmacy1',
        city: 'NY',
        state: 'NY',
        country: 'US',
      });
      prisma.organization.findMany.mockResolvedValue([
        { id: 's1', name: 'Supplier' },
      ]);
      const result = await repo.findActiveSuppliersInScope('pharmacy1');
      expect(result).toEqual([{ id: 's1', name: 'Supplier' }]);
      const where = prisma.organization.findMany.mock.calls[0][0].where;
      expect(where.OR).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ discoveryScope: 'ANYWHERE' }),
          expect.objectContaining({ discoveryScope: 'COUNTRY' }),
          expect.objectContaining({ discoveryScope: 'STATE' }),
          expect.objectContaining({ discoveryScope: 'CITY' }),
        ]),
      );
    });

    it('only exposes ANYWHERE suppliers when the pharmacy location is unknown', async () => {
      prisma.organization.findFirst.mockResolvedValue(null);
      prisma.organization.findMany.mockResolvedValue([]);
      await repo.findActiveSuppliersInScope('pharmacy1');
      const where = prisma.organization.findMany.mock.calls[0][0].where;
      expect(where.OR).toEqual([{ discoveryScope: 'ANYWHERE' }]);
    });
  });

  describe('findActiveSupplierIds', () => {
    it('returns empty when no ids provided', async () => {
      await expect(repo.findActiveSupplierIds([])).resolves.toEqual([]);
    });

    it('returns matching active supplier ids', async () => {
      prisma.organization.findMany.mockResolvedValue([
        { id: 's1' },
        { id: 's2' },
      ]);
      await expect(
        repo.findActiveSupplierIds(['s1', 's2', 's3']),
      ).resolves.toEqual(['s1', 's2']);
    });
  });

  describe('getOwnerId', () => {
    it('returns ownerId when found', async () => {
      prisma.organization.findUnique.mockResolvedValue({ ownerId: 'u1' });
      await expect(repo.getOwnerId('org1')).resolves.toBe('u1');
    });

    it('returns null when org not found', async () => {
      prisma.organization.findUnique.mockResolvedValue(null);
      await expect(repo.getOwnerId('org1')).resolves.toBeNull();
    });
  });

  describe('findOrgsPage', () => {
    it('returns paginated orgs with total', async () => {
      prisma.organization.findMany.mockResolvedValue([
        { id: 'org1', _count: { members: 2 }, owner: {} },
      ]);
      prisma.organization.count.mockResolvedValue(1);
      const [rows, total] = await repo.findOrgsPage(
        {},
        { orderBy: { name: 'asc' }, skip: 0, take: 10 },
      );
      expect(rows).toHaveLength(1);
      expect(total).toBe(1);
    });

    it('applies search filter', async () => {
      await repo.findOrgsPage(
        { search: 'test' },
        { orderBy: { name: 'asc' }, skip: 0, take: 10 },
      );
      expect(prisma.organization.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: [
              { name: { contains: 'test', mode: 'insensitive' } },
              { email: { contains: 'test', mode: 'insensitive' } },
            ],
          }),
        }),
      );
    });
  });

  describe('create', () => {
    it('creates an org', async () => {
      const data = {
        name: 'Org',
        slug: 'org',
        type: 'PHARMACY' as any,
        email: 'a@b.com',
        status: 'ACTIVE' as any,
      };
      prisma.organization.create.mockResolvedValue({ id: 'org1', ...data });
      await expect(repo.create(data)).resolves.toEqual({ id: 'org1', ...data });
    });
  });

  describe('update', () => {
    it('updates org fields', async () => {
      prisma.organization.update.mockResolvedValue({
        id: 'org1',
        name: 'Updated',
      });
      await repo.update('org1', { name: 'Updated' });
      expect(prisma.organization.update).toHaveBeenCalledWith({
        where: { id: 'org1' },
        data: { name: 'Updated' },
      });
    });
  });

  describe('updateOwner', () => {
    it('sets ownerId', async () => {
      await repo.updateOwner('org1', 'u1');
      expect(prisma.organization.update).toHaveBeenCalledWith({
        where: { id: 'org1' },
        data: { ownerId: 'u1' },
      });
    });
  });
});
