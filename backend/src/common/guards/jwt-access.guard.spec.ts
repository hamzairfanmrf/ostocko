import { Test, TestingModule } from '@nestjs/testing';
import { JwtAccessGuard } from './jwt-access.guard';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@/prisma/prisma.service';
import { UnauthorizedException } from '@nestjs/common';

function makeContext(
  overrides: {
    headers?: Record<string, string>;
    cookies?: Record<string, string>;
    isPublic?: boolean;
    user?: any;
  } = {},
) {
  const request: any = {
    headers: overrides.headers ?? {},
    cookies: overrides.cookies ?? {},
    user: overrides.user ?? undefined,
  };

  return {
    getHandler: jest.fn().mockReturnValue({}),
    getClass: jest.fn().mockReturnValue({}),
    switchToHttp: jest.fn().mockReturnValue({
      getRequest: jest.fn().mockReturnValue(request),
    }),
    _request: request,
    _isPublic: overrides.isPublic ?? false,
  };
}

describe('JwtAccessGuard', () => {
  let guard: JwtAccessGuard;
  let reflector: jest.Mocked<Reflector>;
  let jwtService: jest.Mocked<JwtService>;
  let prisma: any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtAccessGuard,
        {
          provide: Reflector,
          useValue: { getAllAndOverride: jest.fn() },
        },
        {
          provide: JwtService,
          useValue: { verify: jest.fn() },
        },
        {
          provide: PrismaService,
          useValue: {
            user: { findUnique: jest.fn() },
          },
        },
        {
          provide: ConfigService,
          useValue: { getOrThrow: jest.fn().mockReturnValue('test-secret') },
        },
      ],
    }).compile();

    guard = module.get<JwtAccessGuard>(JwtAccessGuard);
    reflector = module.get(Reflector);
    jwtService = module.get(JwtService);
    prisma = module.get(PrismaService);
  });

  it('allows public routes without checking token', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);
    const ctx = makeContext({ isPublic: true });
    const result = await guard.canActivate(ctx as any);
    expect(result).toBe(true);
    expect(jwtService.verify).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedException when no token is present', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    const ctx = makeContext();
    await expect(guard.canActivate(ctx as any)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when token is invalid', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verify.mockImplementation(() => {
      throw new Error('invalid');
    });
    const ctx = makeContext({ headers: { authorization: 'Bearer bad.token' } });
    await expect(guard.canActivate(ctx as any)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when user not found in DB', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verify.mockReturnValue({
      sub: 'user-1',
      userType: 'ORGANIZATION',
    });
    prisma.user.findUnique.mockResolvedValue(null);
    const ctx = makeContext({
      headers: { authorization: 'Bearer valid.token' },
    });
    await expect(guard.canActivate(ctx as any)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('throws UnauthorizedException when user is inactive', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verify.mockReturnValue({
      sub: 'user-1',
      userType: 'ORGANIZATION',
    });
    prisma.user.findUnique.mockResolvedValue({ id: 'user-1', isActive: false });
    const ctx = makeContext({
      headers: { authorization: 'Bearer valid.token' },
    });
    await expect(guard.canActivate(ctx as any)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('attaches user to request when token is valid', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verify.mockReturnValue({
      sub: 'user-1',
      userType: 'ORGANIZATION',
    });
    const user = { id: 'user-1', isActive: true };
    prisma.user.findUnique.mockResolvedValue(user);
    const ctx = makeContext({
      headers: { authorization: 'Bearer valid.token' },
    });
    const result = await guard.canActivate(ctx as any);
    expect(result).toBe(true);
    expect(ctx._request.user).toEqual(user);
  });

  it('extracts token from cookie when no authorization header', async () => {
    reflector.getAllAndOverride.mockReturnValue(false);
    jwtService.verify.mockReturnValue({
      sub: 'user-1',
      userType: 'ORGANIZATION',
    });
    const user = { id: 'user-1', isActive: true };
    prisma.user.findUnique.mockResolvedValue(user);
    const ctx = makeContext({ cookies: { access_token: 'cookie.token' } });
    const result = await guard.canActivate(ctx as any);
    expect(result).toBe(true);
    expect(jwtService.verify).toHaveBeenCalledWith(
      'cookie.token',
      expect.any(Object),
    );
  });
});
