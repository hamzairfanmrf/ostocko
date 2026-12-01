import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { SuppliersService } from './suppliers.service';
import type { ListSuppliersQueryDto } from './dto/list-suppliers-query.dto';

const PHARMACY = { id: 'org1', city: 'NY', state: 'NY', country: 'US' };

function platformSupplier(overrides: Record<string, unknown> = {}) {
  return {
    id: 's1',
    name: 'PharmCo',
    email: 'a@b.com',
    phone: null,
    city: 'NY',
    country: 'US',
    taxId: null,
    discoveryScope: 'CITY',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function externalSupplier(overrides: Record<string, unknown> = {}) {
  return {
    id: 'es1',
    name: 'ExtCo',
    email: 'a@b.com',
    phone: null,
    address: null,
    city: 'LA',
    country: 'US',
    taxId: null,
    contactPerson: null,
    contactEmail: null,
    contactPhone: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('SuppliersService', () => {
  let service: SuppliersService;
  let prisma: {
    organization: { findFirst: jest.Mock; findMany: jest.Mock };
    externalSupplier: { findFirst: jest.Mock; findMany: jest.Mock };
  };

  beforeEach(async () => {
    prisma = {
      organization: { findFirst: jest.fn(), findMany: jest.fn() },
      externalSupplier: { findFirst: jest.fn(), findMany: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SuppliersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(SuppliersService);
  });

  describe('getById', () => {
    it('returns platform supplier when found and in the pharmacy discovery scope', async () => {
      // First findFirst call resolves the pharmacy location, second the supplier.
      prisma.organization.findFirst
        .mockResolvedValueOnce(PHARMACY)
        .mockResolvedValueOnce(platformSupplier());
      prisma.externalSupplier.findFirst.mockResolvedValue(null);
      const result = await service.getById('org1', 's1');
      expect(result.type).toBe('PLATFORM');
      expect(result.name).toBe('PharmCo');
    });

    it('hides an out-of-scope platform supplier', async () => {
      prisma.organization.findFirst
        .mockResolvedValueOnce(PHARMACY)
        .mockResolvedValueOnce(platformSupplier({ city: 'LA' }));
      prisma.externalSupplier.findFirst.mockResolvedValue(null);
      await expect(service.getById('org1', 's1')).rejects.toThrow();
    });

    it('returns external supplier when found', async () => {
      prisma.organization.findFirst.mockResolvedValue(null);
      prisma.externalSupplier.findFirst.mockResolvedValue(externalSupplier());
      const result = await service.getById('org1', 'es1');
      expect(result.type).toBe('EXTERNAL');
      expect(result.name).toBe('ExtCo');
    });

    it('throws when not found in either table', async () => {
      prisma.organization.findFirst.mockResolvedValue(null);
      prisma.externalSupplier.findFirst.mockResolvedValue(null);
      await expect(service.getById('org1', 'nonexistent')).rejects.toThrow();
    });
  });

  describe('list', () => {
    it('returns combined and paginated suppliers', async () => {
      prisma.organization.findFirst.mockResolvedValue(PHARMACY);
      prisma.organization.findMany.mockResolvedValue([
        platformSupplier({ city: 'NY', country: 'US' }),
      ]);
      prisma.externalSupplier.findMany.mockResolvedValue([]);

      const query = {
        page: 1,
        limit: 10,
        sortBy: 'name',
        order: 'asc',
      } as ListSuppliersQueryDto;
      const result = await service.list('org1', query);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].type).toBe('PLATFORM');
      expect(result.total).toBe(1);
      expect(result.page).toBe(1);
    });

    it('scopes platform supplier lookup to the pharmacy location', async () => {
      prisma.organization.findFirst.mockResolvedValue(PHARMACY);
      prisma.organization.findMany.mockResolvedValue([]);
      prisma.externalSupplier.findMany.mockResolvedValue([]);
      const query = {
        page: 1,
        limit: 10,
        sortBy: 'name',
        order: 'asc',
      } as ListSuppliersQueryDto;
      await service.list('org1', query);
      const where = prisma.organization.findMany.mock.calls[0][0].where;
      expect(where.type).toBe('SUPPLIER');
      expect(where.OR).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ discoveryScope: 'ANYWHERE' }),
          expect.objectContaining({ discoveryScope: 'COUNTRY' }),
          expect.objectContaining({ discoveryScope: 'STATE' }),
          expect.objectContaining({ discoveryScope: 'CITY' }),
        ]),
      );
    });

    it('only exposes ANYWHERE suppliers when the pharmacy has no location', async () => {
      prisma.organization.findFirst.mockResolvedValue(null);
      prisma.organization.findMany.mockResolvedValue([]);
      prisma.externalSupplier.findMany.mockResolvedValue([]);
      const query = {
        page: 1,
        limit: 10,
        sortBy: 'name',
        order: 'asc',
      } as ListSuppliersQueryDto;
      await service.list('org1', query);
      const where = prisma.organization.findMany.mock.calls[0][0].where;
      expect(where.OR).toEqual([{ discoveryScope: 'ANYWHERE' }]);
    });

    it('filters by type EXTERNAL', async () => {
      prisma.organization.findMany.mockResolvedValue([]);
      prisma.externalSupplier.findMany.mockResolvedValue([externalSupplier()]);

      const query = {
        page: 1,
        limit: 10,
        sortBy: 'name',
        order: 'asc',
        type: 'EXTERNAL',
      } as ListSuppliersQueryDto;
      const result = await service.list('org1', query);
      expect(result.data).toHaveLength(1);
      expect(result.data[0].type).toBe('EXTERNAL');
    });

    it('filters by type PLATFORM', async () => {
      prisma.organization.findFirst.mockResolvedValue(PHARMACY);
      prisma.organization.findMany.mockResolvedValue([platformSupplier()]);
      const query = {
        page: 1,
        limit: 10,
        sortBy: 'name',
        order: 'asc',
        type: 'PLATFORM',
      } as ListSuppliersQueryDto;
      const result = await service.list('org1', query);
      expect(result.data).toHaveLength(1);
      expect(result.total).toBe(1);
    });

    it('applies search filter alongside the discovery scope', async () => {
      prisma.organization.findFirst.mockResolvedValue(PHARMACY);
      prisma.organization.findMany.mockResolvedValue([]);
      prisma.externalSupplier.findMany.mockResolvedValue([]);
      const query = {
        page: 1,
        limit: 10,
        sortBy: 'name',
        order: 'asc',
        search: 'test',
      } as ListSuppliersQueryDto;
      await service.list('org1', query);
      expect(prisma.organization.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            OR: expect.any(Array),
            AND: expect.arrayContaining([
              expect.objectContaining({ OR: expect.any(Array) }),
            ]),
          }),
        }),
      );
    });
  });
});
