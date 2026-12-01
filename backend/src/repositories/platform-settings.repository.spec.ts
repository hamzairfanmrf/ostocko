import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { PlatformSettingsRepository } from './platform-settings.repository';

describe('PlatformSettingsRepository', () => {
  let repo: PlatformSettingsRepository;
  let prisma: {
    platformSettings: {
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      platformSettings: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlatformSettingsRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(PlatformSettingsRepository);
  });

  describe('findFirst', () => {
    it('returns null when no settings exist', async () => {
      prisma.platformSettings.findFirst.mockResolvedValue(null);
      await expect(repo.findFirst()).resolves.toBeNull();
    });

    it('returns settings when they exist', async () => {
      const settings = { id: 's1', platformName: 'Test' };
      prisma.platformSettings.findFirst.mockResolvedValue(settings);
      await expect(repo.findFirst()).resolves.toEqual(settings);
    });
  });

  describe('upsert', () => {
    it('creates new settings when none exist', async () => {
      prisma.platformSettings.findFirst.mockResolvedValue(null);
      const data = { platformName: 'New', supportEmail: 'a@b.com' };
      prisma.platformSettings.create.mockResolvedValue({ id: 's1', ...data });
      const result = await repo.upsert(data);
      expect(result).toEqual({ id: 's1', ...data });
      expect(prisma.platformSettings.create).toHaveBeenCalledWith({ data });
    });

    it('updates existing settings', async () => {
      prisma.platformSettings.findFirst.mockResolvedValue({
        id: 's1',
        platformName: 'Old',
      });
      const data = { platformName: 'Updated' };
      prisma.platformSettings.update.mockResolvedValue({ id: 's1', ...data });
      const result = await repo.upsert(data);
      expect(result).toEqual({ id: 's1', ...data });
      expect(prisma.platformSettings.update).toHaveBeenCalledWith({
        where: { id: 's1' },
        data,
      });
    });
  });
});
