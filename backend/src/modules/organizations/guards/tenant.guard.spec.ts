import { Test, TestingModule } from '@nestjs/testing';
import { TenantGuard } from './tenant.guard';
import { Reflector } from '@nestjs/core';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { OrganizationStatus } from '@db';

function makeContext(user?: any, isPublic = false) {
  return {
    getHandler: jest.fn().mockReturnValue({}),
    getClass: jest.fn().mockReturnValue({}),
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue({ user }),
    }),
    _isPublic: isPublic,
  };
}

describe('TenantGuard', () => {
  let guard: TenantGuard;
  let reflector: jest.Mocked<Reflector>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantGuard,
        { provide: Reflector, useValue: { getAllAndOverride: jest.fn() } },
      ],
    }).compile();

    guard = module.get<TenantGuard>(TenantGuard);
    reflector = module.get(Reflector);
  });

  it('allows public routes', () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    const ctx = makeContext(undefined, true);
    expect(guard.canActivate(ctx as any)).toBe(true);
  });

  it('throws UnauthorizedException when user is missing on non-public route', () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = makeContext(undefined);
    expect(() => guard.canActivate(ctx as any)).toThrow(UnauthorizedException);
  });

  it('allows platform users unconditionally', () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = makeContext({ userType: 'PLATFORM' });
    expect(guard.canActivate(ctx as any)).toBe(true);
  });

  it('allows a suspended org on tenant-open routes', () => {
    reflector.getAllAndOverride
      .mockReturnValueOnce(false) // isPublic
      .mockReturnValueOnce(true); // isTenantOpen
    const ctx = makeContext({
      userType: 'ORGANIZATION',
      organization: { status: OrganizationStatus.SUSPENDED },
    });
    expect(guard.canActivate(ctx as any)).toBe(true);
  });

  it('throws ForbiddenException when org user has no organization', () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = makeContext({ userType: 'ORGANIZATION', organization: null });
    expect(() => guard.canActivate(ctx as any)).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when org is suspended', () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = makeContext({
      userType: 'ORGANIZATION',
      organization: { status: OrganizationStatus.SUSPENDED },
    });
    expect(() => guard.canActivate(ctx as any)).toThrow(ForbiddenException);
  });

  it('throws ForbiddenException when org is inactive', () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = makeContext({
      userType: 'ORGANIZATION',
      organization: { status: OrganizationStatus.INACTIVE },
    });
    expect(() => guard.canActivate(ctx as any)).toThrow(ForbiddenException);
  });

  it('allows org user with active organization', () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = makeContext({
      userType: 'ORGANIZATION',
      organization: { status: OrganizationStatus.ACTIVE },
    });
    expect(guard.canActivate(ctx as any)).toBe(true);
  });
});
