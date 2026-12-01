import { Test, TestingModule } from '@nestjs/testing';
import { RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';

function makeContext(user?: any, requiredRoles?: string[]) {
  return {
    getHandler: jest.fn().mockReturnValue({}),
    getClass: jest.fn().mockReturnValue({}),
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue({ user }),
    }),
    _requiredRoles: requiredRoles,
  };
}

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: jest.Mocked<Reflector>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesGuard,
        { provide: Reflector, useValue: { getAllAndOverride: jest.fn() } },
      ],
    }).compile();

    guard = module.get<RolesGuard>(RolesGuard);
    reflector = module.get(Reflector);
  });

  it('allows when no roles are required', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const ctx = makeContext(undefined);
    expect(guard.canActivate(ctx as any)).toBe(true);
  });

  it('allows when required roles is empty array', () => {
    reflector.getAllAndOverride.mockReturnValue([]);
    const ctx = makeContext(undefined);
    expect(guard.canActivate(ctx as any)).toBe(true);
  });

  it('throws ForbiddenException when user is missing', () => {
    reflector.getAllAndOverride.mockReturnValue(['platform_admin']);
    const ctx = makeContext(undefined);
    expect(() => guard.canActivate(ctx as any)).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when user role is not in required list', () => {
    reflector.getAllAndOverride.mockReturnValue(['platform_admin']);
    const user = { role: { name: 'organization_member' } };
    const ctx = makeContext(user);
    expect(() => guard.canActivate(ctx as any)).toThrow(ForbiddenException);
  });

  it('allows when user role matches required role', () => {
    reflector.getAllAndOverride.mockReturnValue([
      'platform_admin',
      'platform_owner',
    ]);
    const user = { role: { name: 'platform_admin' } };
    const ctx = makeContext(user);
    expect(guard.canActivate(ctx as any)).toBe(true);
  });

  it('throws ForbiddenException when user has no role assigned', () => {
    reflector.getAllAndOverride.mockReturnValue(['platform_admin']);
    const user = { role: undefined };
    const ctx = makeContext(user);
    expect(() => guard.canActivate(ctx as any)).toThrow(ForbiddenException);
  });
});
