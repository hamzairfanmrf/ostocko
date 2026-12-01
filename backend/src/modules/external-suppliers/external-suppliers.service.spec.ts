import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { ExternalSuppliersService } from './external-suppliers.service';

describe('ExternalSuppliersService', () => {
  let service: ExternalSuppliersService;
  let prisma: {
    externalSupplier: {
      create: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
    };
  };

  const pharmacyUser = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'PHARMACY' },
  };

  beforeEach(async () => {
    prisma = {
      externalSupplier: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExternalSuppliersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(ExternalSuppliersService);
  });

  describe('create', () => {
    const dto = {
      name: 'Test Supplier',
      email: 'test@supplier.com',
      phone: '1234567890',
      city: 'New York',
      country: 'US',
    } as any;

    it('creates a new external supplier', async () => {
      prisma.externalSupplier.findFirst.mockResolvedValue(null);
      prisma.externalSupplier.create.mockResolvedValue({
        id: 'es1',
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        city: dto.city,
        country: dto.country,
        taxId: null,
        createdAt: new Date(),
      });

      const result = await service.create(pharmacyUser as any, dto);
      expect(result.id).toBe('es1');
      expect(result.type).toBe('EXTERNAL');
      expect(prisma.externalSupplier.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ pharmacyId: 'org1' }),
        }),
      );
    });

    it('throws ConflictException when duplicate exists', async () => {
      prisma.externalSupplier.findFirst.mockResolvedValue({ id: 'es1' });
      await expect(service.create(pharmacyUser as any, dto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('creates without optional fields', async () => {
      const minimalDto = { name: 'Minimal' } as any;
      prisma.externalSupplier.findFirst.mockResolvedValue(null);
      prisma.externalSupplier.create.mockResolvedValue({
        id: 'es2',
        name: 'Minimal',
        email: null,
        phone: null,
        city: null,
        country: null,
        taxId: null,
        createdAt: new Date(),
      });

      const result = await service.create(pharmacyUser as any, minimalDto);
      expect(result.name).toBe('Minimal');
      expect(prisma.externalSupplier.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            name: 'Minimal',
            email: null,
            phone: null,
          }),
        }),
      );
    });
  });

  describe('remove', () => {
    it('soft deletes an existing supplier', async () => {
      prisma.externalSupplier.findFirst.mockResolvedValue({ id: 'es1' });
      prisma.externalSupplier.update.mockResolvedValue({ id: 'es1' });

      const result = await service.remove(pharmacyUser as any, 'es1');
      expect(result.message).toBe('External supplier deleted successfully');
      expect(prisma.externalSupplier.update).toHaveBeenCalledWith({
        where: { id: 'es1' },
        data: expect.objectContaining({ deletedAt: expect.any(Date) }),
      });
    });

    it('throws NotFoundException when supplier does not exist', async () => {
      prisma.externalSupplier.findFirst.mockResolvedValue(null);
      await expect(
        service.remove(pharmacyUser as any, 'nonexistent'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
