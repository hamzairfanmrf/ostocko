import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { ConfigService } from '@nestjs/config';
import { SettingsCacheService } from '@/common/services/settings-cache.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: jest.Mocked<AuthService>;

  const mockRes = () => ({ cookie: jest.fn() });

  beforeEach(async () => {
    const mockAuthService = {
      signup: jest.fn(),
      login: jest.fn(),
      logout: jest.fn(),
      refresh: jest.fn(),
      verifyEmail: jest.fn(),
      resendVerificationEmail: jest.fn(),
      forgotPassword: jest.fn(),
      resetPassword: jest.fn(),
      getMe: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: mockAuthService },
        {
          provide: ConfigService,
          useValue: { get: jest.fn().mockReturnValue(undefined) },
        },
        {
          provide: SettingsCacheService,
          useValue: { getSettings: jest.fn().mockResolvedValue({}) },
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    authService = module.get(AuthService);
  });

  describe('signup', () => {
    it('delegates to authService.signup', async () => {
      const dto: any = {
        email: 'a@b.com',
        password: 'pass',
        firstName: 'A',
        lastName: 'B',
        orgName: 'Org',
        orgType: 'PHARMACY',
      };
      authService.signup.mockResolvedValue({
        message:
          'Account created. Please check your email to verify your address.',
      });
      const result = await controller.signup(dto);
      expect(result.message).toBeDefined();
      expect(authService.signup).toHaveBeenCalledWith(dto);
    });
  });

  describe('login', () => {
    it('sets cookies and returns user', async () => {
      const dto: any = { email: 'a@b.com', password: 'pass' };
      authService.login.mockResolvedValue({
        accessToken: 'at',
        refreshToken: 'rt',
        user: { id: 'u1', userType: 'PLATFORM' },
      } as any);
      const res = mockRes() as any;
      const result = await controller.login(dto, res);
      expect(result).toEqual({ user: { id: 'u1', userType: 'PLATFORM' } });
      expect(res.cookie).toHaveBeenCalledWith(
        'access_token',
        'at',
        expect.any(Object),
      );
      expect(res.cookie).toHaveBeenCalledWith(
        'refresh_token',
        'rt',
        expect.any(Object),
      );
    });
  });

  describe('logout', () => {
    it('calls authService.logout and clears cookies', async () => {
      authService.logout.mockResolvedValue(undefined);
      const res = mockRes() as any;
      const user: any = { id: 'u1' };
      await controller.logout(user, res);
      expect(authService.logout).toHaveBeenCalledWith('u1');
      expect(res.cookie).toHaveBeenCalledWith(
        'access_token',
        '',
        expect.any(Object),
      );
      expect(res.cookie).toHaveBeenCalledWith(
        'refresh_token',
        '',
        expect.any(Object),
      );
    });
  });

  describe('refresh', () => {
    it('throws UnauthorizedException when no refresh cookie', async () => {
      const req: any = { cookies: {} };
      const res = mockRes() as any;
      await expect(controller.refresh(req, res)).rejects.toThrow(
        'No refresh token provided',
      );
      expect(authService.refresh).not.toHaveBeenCalled();
    });

    it('rotates tokens when valid cookie present', async () => {
      authService.refresh.mockResolvedValue({
        accessToken: 'new-at',
        refreshToken: 'new-rt',
        user: { id: 'u1', userType: 'PLATFORM' },
      } as any);
      const req: any = { cookies: { refresh_token: 'old-rt' } };
      const res = mockRes() as any;
      const result = await controller.refresh(req, res);
      expect(result).toEqual({ user: { id: 'u1', userType: 'PLATFORM' } });
      expect(res.cookie).toHaveBeenCalledWith(
        'access_token',
        'new-at',
        expect.any(Object),
      );
    });
  });

  describe('verifyEmail', () => {
    it('delegates to authService.verifyEmail', () => {
      authService.verifyEmail.mockResolvedValue({
        message: 'Email verified successfully',
      });
      const dto: any = { token: 'tok' };
      const result = controller.verifyEmail(dto);
      expect(authService.verifyEmail).toHaveBeenCalledWith('tok');
      return expect(result).resolves.toEqual({
        message: 'Email verified successfully',
      });
    });
  });

  describe('forgotPassword', () => {
    it('delegates to authService.forgotPassword', async () => {
      authService.forgotPassword.mockResolvedValue({
        message:
          'If an account with that email exists, a reset link has been sent.',
      });
      const dto: any = { email: 'a@b.com' };
      await controller.forgotPassword(dto);
      expect(authService.forgotPassword).toHaveBeenCalledWith('a@b.com');
    });
  });

  describe('resendVerification', () => {
    it('delegates to authService.resendVerificationEmail', async () => {
      authService.resendVerificationEmail.mockResolvedValue({
        message:
          'If your account is not verified, a new verification email has been sent.',
      });
      const dto: any = { email: 'a@b.com' };
      const result = await controller.resendVerification(dto);
      expect(authService.resendVerificationEmail).toHaveBeenCalledWith(
        'a@b.com',
      );
      expect(result.message).toContain('verification email has been sent');
    });
  });

  describe('resetPassword', () => {
    it('delegates to authService.resetPassword', async () => {
      authService.resetPassword.mockResolvedValue({
        message: 'Password reset successfully',
      });
      const dto: any = { token: 'tok', password: 'newpass' };
      await controller.resetPassword(dto);
      expect(authService.resetPassword).toHaveBeenCalledWith('tok', 'newpass');
    });
  });

  describe('getMe', () => {
    it('delegates to authService.getMe with user id', async () => {
      authService.getMe.mockResolvedValue({ id: 'u1' } as any);
      const user: any = { id: 'u1' };
      await controller.getMe(user);
      expect(authService.getMe).toHaveBeenCalledWith('u1');
    });
  });

  describe('production mode with cookie domain', () => {
    let prodController: AuthController;
    let prodAuthService: jest.Mocked<AuthService>;

    beforeEach(async () => {
      const mockAuthService = {
        signup: jest.fn(),
        login: jest.fn(),
        logout: jest.fn(),
        refresh: jest.fn(),
        verifyEmail: jest.fn(),
        forgotPassword: jest.fn(),
        resetPassword: jest.fn(),
        getMe: jest.fn(),
      };

      const module = await Test.createTestingModule({
        controllers: [AuthController],
        providers: [
          { provide: AuthService, useValue: mockAuthService },
          {
            provide: ConfigService,
            useValue: {
              get: jest.fn((key: string) => {
                if (key === 'NODE_ENV') return 'production';
                if (key === 'COOKIE_DOMAIN') return '.example.com';
                return undefined;
              }),
            },
          },
          {
            provide: SettingsCacheService,
            useValue: { getSettings: jest.fn().mockResolvedValue({}) },
          },
        ],
      }).compile();

      prodController = module.get<AuthController>(AuthController);
      prodAuthService = module.get(AuthService);
    });

    it('sets secure cookies in production mode', async () => {
      prodAuthService.login.mockResolvedValue({
        accessToken: 'at',
        refreshToken: 'rt',
        user: { id: 'u1', userType: 'PLATFORM' },
      } as any);
      const res = { cookie: jest.fn() } as any;
      const result = await prodController.login(
        { email: 'a@b.com', password: 'pass' },
        res,
      );
      expect(result).toEqual({ user: { id: 'u1', userType: 'PLATFORM' } });
      // In production with domain, cookies should include domain option
      const cookieCall = res.cookie.mock.calls[0];
      expect(cookieCall[2]).toMatchObject({
        secure: true,
        domain: '.example.com',
      });
    });

    it('clears cookies with domain in production logout', async () => {
      prodAuthService.logout.mockResolvedValue(undefined);
      const res = { cookie: jest.fn() } as any;
      await prodController.logout({ id: 'u1' } as any, res);
      const clearCall = res.cookie.mock.calls[0];
      expect(clearCall[2]).toMatchObject({ maxAge: 0, domain: '.example.com' });
    });

    it('refreshes tokens in production mode', async () => {
      prodAuthService.refresh.mockResolvedValue({
        accessToken: 'new-at',
        refreshToken: 'new-rt',
        user: { id: 'u1', userType: 'PLATFORM' },
      } as any);
      const req: any = { cookies: { refresh_token: 'old-rt' } };
      const res = { cookie: jest.fn() } as any;
      const result = await prodController.refresh(req, res);
      expect(result).toEqual({ user: { id: 'u1', userType: 'PLATFORM' } });
    });

    it('throws UnauthorizedException when no refresh cookie in production', async () => {
      const req: any = { cookies: {} };
      const res = { cookie: jest.fn() } as any;
      await expect(prodController.refresh(req, res)).rejects.toThrow(
        'No refresh token provided',
      );
    });
  });
});
