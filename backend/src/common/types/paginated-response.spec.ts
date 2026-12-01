import { toPaginatedResult } from './paginated-response.type';

describe('toPaginatedResult', () => {
  it('returns correct shape', () => {
    const result = toPaginatedResult([1, 2, 3], 30, 2, 10);
    expect(result).toEqual({
      data: [1, 2, 3],
      total: 30,
      page: 2,
      limit: 10,
      totalPages: 3,
    });
  });

  it('rounds up totalPages', () => {
    const result = toPaginatedResult([], 21, 1, 20);
    expect(result.totalPages).toBe(2);
  });

  it('handles zero total', () => {
    const result = toPaginatedResult([], 0, 1, 20);
    expect(result.totalPages).toBe(0);
  });
});
