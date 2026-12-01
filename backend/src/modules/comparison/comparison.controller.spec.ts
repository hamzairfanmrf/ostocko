import { Test, TestingModule } from '@nestjs/testing';
import { ComparisonController } from './comparison.controller';
import { ComparisonService } from './comparison.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

describe('ComparisonController', () => {
  let controller: ComparisonController;
  let comparisonService: { getComparison: jest.Mock };

  const user = {
    id: 'u1',
    organizationId: 'org1',
    organization: { type: 'PHARMACY' },
  } as unknown as AuthenticatedUser;

  beforeEach(async () => {
    comparisonService = { getComparison: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ComparisonController],
      providers: [{ provide: ComparisonService, useValue: comparisonService }],
    }).compile();

    controller = module.get(ComparisonController);
  });

  it('calls service with defaults when no query params', async () => {
    comparisonService.getComparison.mockResolvedValue({
      products: [],
      insights: [],
      meta: {},
    });

    await controller.getComparison(user, 'rfq1');

    expect(comparisonService.getComparison).toHaveBeenCalledWith(
      'rfq1',
      'org1',
      0,
      100,
      false,
      undefined,
    );
  });

  it('calls service with parsed query params', async () => {
    comparisonService.getComparison.mockResolvedValue({
      products: [],
      insights: [],
      meta: {},
    });

    await controller.getComparison(user, 'rfq1', '10', '50', 'true');

    expect(comparisonService.getComparison).toHaveBeenCalledWith(
      'rfq1',
      'org1',
      10,
      50,
      true,
      undefined,
    );
  });

  it('calls service with all=false when all param is not true', async () => {
    comparisonService.getComparison.mockResolvedValue({
      products: [],
      insights: [],
      meta: {},
    });

    await controller.getComparison(user, 'rfq1', '0', '100', 'false');

    expect(comparisonService.getComparison).toHaveBeenCalledWith(
      'rfq1',
      'org1',
      0,
      100,
      false,
      undefined,
    );
  });

  it('parses comma-separated priorities into an array', async () => {
    comparisonService.getComparison.mockResolvedValue({
      products: [],
      insights: [],
      meta: {},
    });

    await controller.getComparison(
      user,
      'rfq1',
      '0',
      '100',
      'false',
      'price, expiry, discount',
    );

    expect(comparisonService.getComparison).toHaveBeenCalledWith(
      'rfq1',
      'org1',
      0,
      100,
      false,
      ['price', 'expiry', 'discount'],
    );
  });
});
