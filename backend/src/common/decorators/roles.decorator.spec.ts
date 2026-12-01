import { ROLES_KEY, Roles } from './roles.decorator';

describe('Roles decorator', () => {
  it('sets ROLES_KEY metadata with given roles', () => {
    @Roles('platform_admin', 'platform_owner')
    class TestHandler {}
    const value = Reflect.getMetadata(ROLES_KEY, TestHandler);
    expect(value).toEqual(['platform_admin', 'platform_owner']);
  });

  it('sets empty array when no roles provided', () => {
    @Roles()
    class TestHandler {}
    const value = Reflect.getMetadata(ROLES_KEY, TestHandler);
    expect(value).toEqual([]);
  });
});
