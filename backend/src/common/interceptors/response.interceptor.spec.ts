import { ResponseInterceptor } from './response.interceptor';
import { of } from 'rxjs';

describe('ResponseInterceptor', () => {
  let interceptor: ResponseInterceptor<unknown>;

  beforeEach(() => {
    interceptor = new ResponseInterceptor();
  });

  function runInterceptor(data: unknown) {
    const callHandler = { handle: () => of(data) };
    let result: unknown;
    interceptor.intercept({} as any, callHandler as any).subscribe((v) => {
      result = v;
    });
    return result;
  }

  it('wraps a plain value in success envelope', () => {
    const result = runInterceptor({ id: '1', name: 'test' });
    expect(result).toEqual({ success: true, data: { id: '1', name: 'test' } });
  });

  it('wraps null in success envelope', () => {
    const result = runInterceptor(null);
    expect(result).toEqual({ success: true, data: null });
  });

  it('wraps string in success envelope', () => {
    const result = runInterceptor('hello');
    expect(result).toEqual({ success: true, data: 'hello' });
  });

  it('detects paginated response and adds meta', () => {
    const paginated = {
      data: [{ id: '1' }],
      total: 5,
      page: 1,
      limit: 20,
      totalPages: 1,
    };
    const result = runInterceptor(paginated) as any;
    expect(result.success).toBe(true);
    expect(result.data).toEqual([{ id: '1' }]);
    expect(result.meta).toEqual({
      page: 1,
      limit: 20,
      total: 5,
      totalPages: 1,
    });
  });

  it('does not add meta when object is missing pagination fields', () => {
    const partial = { data: [], total: 5, page: 1 };
    const result = runInterceptor(partial) as any;
    expect(result.meta).toBeUndefined();
  });
});
