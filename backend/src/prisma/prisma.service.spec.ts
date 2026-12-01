import { ConfigService } from '@nestjs/config';

// Mock the Prisma adapter - must be before any imports that use it
jest.mock('@prisma/adapter-pg', () => ({
  PrismaPg: jest.fn().mockImplementation(() => ({})),
}));

// Mock the PrismaClient from @db - PrismaService extends PrismaClient
// We need to mock it as a class that can be extended
const mockConnect = jest.fn().mockResolvedValue(undefined);
const mockDisconnect = jest.fn().mockResolvedValue(undefined);

jest.mock('@db', () => {
  class MockPrismaClient {
    $connect = mockConnect;
    $disconnect = mockDisconnect;
    constructor(_options?: any) {}
  }
  return { PrismaClient: MockPrismaClient };
});

// Import after mocks are set up
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  let service: PrismaService;
  let configService: ConfigService;

  beforeEach(() => {
    mockConnect.mockClear();
    mockDisconnect.mockClear();

    configService = {
      getOrThrow: jest.fn().mockReturnValue('postgresql://localhost:5432/test'),
      get: jest.fn().mockReturnValue(undefined),
    } as unknown as ConfigService;

    service = new PrismaService(configService);
  });

  it('is defined', () => {
    expect(service).toBeDefined();
  });

  it('onModuleInit calls $connect', async () => {
    await service.onModuleInit();
    expect(mockConnect).toHaveBeenCalled();
  });

  it('onModuleDestroy calls $disconnect', async () => {
    await service.onModuleDestroy();
    expect(mockDisconnect).toHaveBeenCalled();
  });
});
