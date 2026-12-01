import { Test, TestingModule } from '@nestjs/testing';
import { ComparisonService } from './comparison.service';
import { ComparisonQueryService } from './comparison-query.service';

describe('ComparisonService', () => {
  let service: ComparisonService;
  let queryService: { getComparison: jest.Mock };

  beforeEach(async () => {
    queryService = { getComparison: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComparisonService,
        { provide: ComparisonQueryService, useValue: queryService },
      ],
    }).compile();

    service = module.get(ComparisonService);
  });

  it('delegates to queryService.getComparison with defaults', async () => {
    queryService.getComparison.mockResolvedValue({
      products: [],
      insights: [],
      meta: {},
    });

    const result = await service.getComparison('rfq1', 'org1');

    expect(queryService.getComparison).toHaveBeenCalledWith(
      'rfq1',
      'org1',
      0,
      100,
      false,
      undefined,
    );
    expect(result).toEqual({ products: [], insights: [], meta: {} });
  });

  it('passes pagination params', async () => {
    queryService.getComparison.mockResolvedValue({
      products: [],
      insights: [],
      meta: {},
    });

    await service.getComparison('rfq1', 'org1', 10, 50, true);

    expect(queryService.getComparison).toHaveBeenCalledWith(
      'rfq1',
      'org1',
      10,
      50,
      true,
      undefined,
    );
  });

  it('forwards priorities to the query service', async () => {
    queryService.getComparison.mockResolvedValue({
      products: [],
      insights: [],
      meta: {},
    });

    await service.getComparison('rfq1', 'org1', 0, 100, false, [
      'price',
      'expiry',
    ]);

    expect(queryService.getComparison).toHaveBeenCalledWith(
      'rfq1',
      'org1',
      0,
      100,
      false,
      ['price', 'expiry'],
    );
  });
});
