import { PERMISSIONS_KEY, RequirePermission } from './permission.decorator';

describe('RequirePermission decorator', () => {
  it('sets PERMISSIONS_KEY metadata with given permissions', () => {
    @RequirePermission('users.read', 'users.write')
    class TestHandler {}
    const value = Reflect.getMetadata(PERMISSIONS_KEY, TestHandler);
    expect(value).toEqual(['users.read', 'users.write']);
  });

  it('sets single permission', () => {
    @RequirePermission('settings.read')
    class TestHandler {}
    const value = Reflect.getMetadata(PERMISSIONS_KEY, TestHandler);
    expect(value).toEqual(['settings.read']);
  });
});
