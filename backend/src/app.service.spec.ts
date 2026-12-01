import { Test, TestingModule } from '@nestjs/testing';
import { AppService } from './app.service';
import { PrismaService } from '@/prisma/prisma.service';

describe('AppService', () => {
  let service: AppService;
  let prisma: jest.Mocked<PrismaService>;

  beforeEach(async () => {
    const mockPrisma = {
      $queryRaw: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [AppService, { provide: PrismaService, useValue: mockPrisma }],
    }).compile();

    service = module.get<AppService>(AppService);
    prisma = module.get(PrismaService);
  });

  describe('getHello', () => {
    it('returns Hello World!', () => {
      expect(service.getHello()).toBe('Hello World!');
    });
  });

  describe('getHealth', () => {
    it('returns ok status when DB query succeeds', async () => {
      (prisma.$queryRaw as jest.Mock).mockResolvedValue([{ '?column?': 1 }]);
      const result = await service.getHealth();
      expect(result.status).toBe('ok');
      expect(result.database).toBe('ok');
      expect(typeof result.uptime).toBe('number');
    });

    it('returns degraded status when DB query fails', async () => {
      (prisma.$queryRaw as jest.Mock).mockRejectedValue(
        new Error('connection refused'),
      );
      const result = await service.getHealth();
      expect(result.status).toBe('degraded');
      expect(result.database).toBe('error');
    });
  });
});
