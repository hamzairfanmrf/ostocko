import { IS_PUBLIC_KEY, Public } from './public.decorator';

describe('Public decorator', () => {
  it('sets IS_PUBLIC_KEY metadata to true', () => {
    @Public()
    class TestRoute {}
    const value = Reflect.getMetadata(IS_PUBLIC_KEY, TestRoute);
    expect(value).toBe(true);
  });
});
