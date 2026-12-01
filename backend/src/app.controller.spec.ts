import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let controller: AppController;
  let appService: jest.Mocked<AppService>;

  beforeEach(async () => {
    const mockAppService = {
      getHello: jest.fn().mockReturnValue('Hello World!'),
      getHealth: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [{ provide: AppService, useValue: mockAppService }],
    }).compile();

    controller = module.get<AppController>(AppController);
    appService = module.get(AppService);
  });

  describe('getHello', () => {
    it('returns service result', () => {
      expect(controller.getHello()).toBe('Hello World!');
    });
  });

  describe('getHealth', () => {
    it('returns health data without setting response status when ok', async () => {
      const health = {
        status: 'ok' as const,
        uptime: 100,
        database: 'ok' as const,
      };
      appService.getHealth.mockResolvedValue(health);
      const res = { status: jest.fn() } as any;
      const result = await controller.getHealth(res);
      expect(result).toEqual(health);
      expect(res.status).not.toHaveBeenCalled();
    });

    it('sets 503 status when health is degraded', async () => {
      const health = {
        status: 'degraded' as const,
        uptime: 50,
        database: 'error' as const,
      };
      appService.getHealth.mockResolvedValue(health);
      const res = { status: jest.fn() } as any;
      await controller.getHealth(res);
      expect(res.status).toHaveBeenCalledWith(503);
    });
  });
});
