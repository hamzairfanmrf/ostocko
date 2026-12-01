import { Test, TestingModule } from '@nestjs/testing';
import { PermissionGuard } from './permission.guard';
import { Reflector } from '@nestjs/core';
import { RoleRepository } from '@/repositories/role.repository';
import { ForbiddenException } from '@nestjs/common';

function makeContext(user?: any) {
  return {
    getHandler: jest.fn().mockReturnValue({}),
    getClass: jest.fn().mockReturnValue({}),
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue({ user }),
    }),
  };
}

describe('PermissionGuard', () => {
  let guard: PermissionGuard;
  let reflector: jest.Mocked<Reflector>;
  let roleRepo: { findPermissionKeysByRoleId: jest.Mock };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PermissionGuard,
        { provide: Reflector, useValue: { getAllAndOverride: jest.fn() } },
        {
          provide: RoleRepository,
          useValue: { findPermissionKeysByRoleId: jest.fn() },
        },
      ],
    }).compile();

    guard = module.get<PermissionGuard>(PermissionGuard);
    reflector = module.get(Reflector);
    roleRepo = module.get(RoleRepository);
  });

  it('allows public routes even when permissions are required', async () => {
    reflector.getAllAndOverride
      .mockReturnValueOnce(true) // isPublic = true
      .mockReturnValueOnce(['users.read']);
    const ctx = makeContext(undefined);
    const result = await guard.canActivate(ctx as any);
    expect(result).toBe(true);
    expect(roleRepo.findPermissionKeysByRoleId).not.toHaveBeenCalled();
  });

  // Helper: simulate a non-public route with given required permissions
  function mockNonPublicWithPermissions(perms: string[] | undefined) {
    reflector.getAllAndOverride
      .mockReturnValueOnce(false) // isPublic check → not public
      .mockReturnValueOnce(perms); // PERMISSIONS_KEY check
  }

  it('allows when no permissions are required', async () => {
    mockNonPublicWithPermissions(undefined);
    const ctx = makeContext();
    const result = await guard.canActivate(ctx as any);
    expect(result).toBe(true);
  });

  it('allows when required permissions array is empty', async () => {
    mockNonPublicWithPermissions([]);
    const ctx = makeContext();
    const result = await guard.canActivate(ctx as any);
    expect(result).toBe(true);
  });

  it('throws ForbiddenException when user is missing', async () => {
    mockNonPublicWithPermissions(['users.read']);
    const ctx = makeContext(undefined);
    await expect(guard.canActivate(ctx as any)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('throws ForbiddenException when user has no roleId', async () => {
    mockNonPublicWithPermissions(['users.read']);
    const ctx = makeContext({ roleId: undefined });
    await expect(guard.canActivate(ctx as any)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('throws ForbiddenException when role lacks required permission', async () => {
    mockNonPublicWithPermissions(['users.delete']);
    roleRepo.findPermissionKeysByRoleId.mockResolvedValue(['users.read']);
    const ctx = makeContext({ roleId: 'role-1' });
    await expect(guard.canActivate(ctx as any)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('allows when role has all required permissions', async () => {
    mockNonPublicWithPermissions(['users.read', 'users.write']);
    roleRepo.findPermissionKeysByRoleId.mockResolvedValue([
      'users.read',
      'users.write',
    ]);
    const ctx = makeContext({ roleId: 'role-1' });
    const result = await guard.canActivate(ctx as any);
    expect(result).toBe(true);
  });

  it('uses cached permissions on second call for same roleId', async () => {
    // Two canActivate calls → 4 getAllAndOverride calls total
    reflector.getAllAndOverride
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(['users.read']) // call 1
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(['users.read']); // call 2
    roleRepo.findPermissionKeysByRoleId.mockResolvedValue(['users.read']);
    const ctx = makeContext({ roleId: 'role-cached' });
    await guard.canActivate(ctx as any);
    await guard.canActivate(ctx as any);
    expect(roleRepo.findPermissionKeysByRoleId).toHaveBeenCalledTimes(1);
  });
});
