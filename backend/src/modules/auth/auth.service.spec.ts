import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/modules/email/email.service';
import { TokenService } from './services/token.service';
import { PasswordService } from './services/password.service';
import { VerificationService } from './services/verification.service';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { OrganizationInviteRepository } from '@/repositories/organization-invite.repository';
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  InternalServerErrorException,
} from '@nestjs/common';
import { OrganizationStatus } from '@db';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { NotificationService } from '@/modules/notification/notification.service';
import { TwoFactorService } from './services/two-factor.service';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed-password'),
  compare: jest.fn(),
}));

import * as bcrypt from 'bcrypt';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: any;
  let emailService: jest.Mocked<EmailService>;
  let notifications: { notifyAccountCreated: jest.Mock };
  let tokenService: {
    generateTokenPair: jest.Mock;
    verifyRefreshToken: jest.Mock;
    findRefreshToken: jest.Mock;
    revokeToken: jest.Mock;
    revokeUserTokens: jest.Mock;
    cleanupExpiredTokens: jest.Mock;
  };
  let passwordService: { forgotPassword: jest.Mock; resetPassword: jest.Mock };
  let verificationService: { verifyEmail: jest.Mock };
  let userRepo: {
    findByEmail: jest.Mock;
    findActiveByEmail: jest.Mock;
    findActiveById: jest.Mock;
    findActiveByIdWithProfile: jest.Mock;
    create: jest.Mock;
    touchLastLogin: jest.Mock;
    bumpVerificationResend: jest.Mock;
    resetVerificationResend: jest.Mock;
    updateProfile: jest.Mock;
  };
  let orgRepo: { create: jest.Mock; updateOwner: jest.Mock };
  let roleRepo: { findByName: jest.Mock };
  let verificationTokenRepo: {
    create: jest.Mock;
    deleteExpiredByUserId: jest.Mock;
  };

  const twoFactor = { assertSecondFactor: jest.fn() };

  beforeEach(async () => {
    twoFactor.assertSecondFactor.mockReset().mockResolvedValue({});
    tokenService = {
      generateTokenPair: jest.fn().mockResolvedValue({
        accessToken: 'at',
        refreshToken: 'rt',
        user: { id: 'user-1', userType: 'PLATFORM' },
      }),
      verifyRefreshToken: jest.fn(),
      findRefreshToken: jest.fn(),
      revokeToken: jest.fn().mockResolvedValue(undefined),
      revokeUserTokens: jest.fn().mockResolvedValue(undefined),
      cleanupExpiredTokens: jest.fn().mockResolvedValue({
        deletedRefresh: 0,
        deletedVerification: 0,
        deletedPasswordReset: 0,
      }),
    };

    passwordService = { forgotPassword: jest.fn(), resetPassword: jest.fn() };
    verificationService = { verifyEmail: jest.fn() };

    prisma = { $transaction: jest.fn() };

    userRepo = {
      findByEmail: jest.fn(),
      findActiveByEmail: jest.fn(),
      findActiveById: jest.fn(),
      findActiveByIdWithProfile: jest.fn(),
      create: jest.fn(),
      touchLastLogin: jest.fn().mockResolvedValue(undefined),
      bumpVerificationResend: jest.fn().mockResolvedValue(undefined),
      resetVerificationResend: jest.fn().mockResolvedValue(undefined),
      updateProfile: jest.fn(),
    };
    orgRepo = {
      create: jest.fn(),
      updateOwner: jest.fn().mockResolvedValue(undefined),
      findBySlug: jest.fn().mockResolvedValue(null),
      findByEmail: jest.fn().mockResolvedValue(null),
    };
    roleRepo = { findByName: jest.fn() };
    verificationTokenRepo = {
      create: jest.fn().mockResolvedValue({}),
      deleteExpiredByUserId: jest.fn().mockResolvedValue({ count: 0 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: EmailService,
          useValue: {
            buildVerificationLink: jest
              .fn()
              .mockResolvedValue(
                'http://localhost:3000/verify-email?token=verify-token',
              ),
            sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
          },
        },
        { provide: TokenService, useValue: tokenService },
        { provide: PasswordService, useValue: passwordService },
        { provide: VerificationService, useValue: verificationService },
        { provide: UserRepository, useValue: userRepo },
        { provide: OrganizationRepository, useValue: orgRepo },
        { provide: RoleRepository, useValue: roleRepo },
        {
          provide: VerificationTokenRepository,
          useValue: verificationTokenRepo,
        },
        {
          provide: OrganizationInviteRepository,
          useValue: {
            findByHash: jest.fn(),
            markAccepted: jest.fn().mockResolvedValue(undefined),
            acceptAllPendingForEmail: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: SettingsCacheService,
          useValue: {
            getSettings: jest.fn().mockResolvedValue({
              allowSelfRegistration: true,
              requireEmailVerification: true,
              maintenanceMode: false,
              platformName: 'Test',
              supportEmail: 'test@test.com',
              platformUrl: 'http://localhost:3000',
              enableAuditLogging: true,
              maintenanceMessage: null,
              maxUsersPerOrganization: null,
            }),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            notifyAccountCreated: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: TwoFactorService,
          useValue: twoFactor,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    emailService = module.get(EmailService);
    notifications = module.get(NotificationService);
  });

  describe('signup', () => {
    const dto = {
      email: 'test@example.com',
      password: 'password123',
      firstName: 'John',
      lastName: 'Doe',
      orgName: 'Test Org',
      orgType: 'PHARMACY' as any,
    };

    it('throws ConflictException when email already exists', async () => {
      userRepo.findByEmail.mockResolvedValue({ id: 'existing' });
      await expect(service.signup(dto)).rejects.toThrow(ConflictException);
    });

    it('throws InternalServerErrorException when org admin role is missing', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findByName.mockResolvedValue(null);
      await expect(service.signup(dto)).rejects.toThrow(
        InternalServerErrorException,
      );
    });

    it('creates org, user, verification token and sends a single combined welcome/verification email', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findByName.mockResolvedValue({
        id: 'role-1',
        name: 'organization_admin',
      });
      const fakeUser = {
        id: 'user-1',
        email: dto.email,
        organizationId: 'org-1',
      };
      orgRepo.create.mockResolvedValue({ id: 'org-1' });
      userRepo.create.mockResolvedValue(fakeUser);
      prisma.$transaction.mockImplementation((fn: any) => fn({}));

      const result = await service.signup(dto);

      expect(result.message).toContain('Account created');
      // Welcome email now carries the verification link — no separate email.
      expect(notifications.notifyAccountCreated).toHaveBeenCalledWith(
        'org-1',
        expect.objectContaining({
          orgName: dto.orgName,
          email: dto.email,
          verificationUrl:
            'http://localhost:3000/verify-email?token=verify-token',
        }),
      );
      expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
    });

    it('passes organization address fields to org creation', async () => {
      const dtoWithAddress = {
        ...dto,
        orgPhone: '+33 1 23 45 67 89',
        orgAddress: '123 Rue de la Paix',
        orgCity: 'Paris',
        orgCountry: 'France',
        orgWebsite: 'https://example.com',
      };
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findByName.mockResolvedValue({
        id: 'role-1',
        name: 'organization_admin',
      });
      const fakeUser = { id: 'user-1', email: dto.email };
      orgRepo.create.mockResolvedValue({ id: 'org-1' });
      userRepo.create.mockResolvedValue(fakeUser);
      prisma.$transaction.mockImplementation((fn: any) => fn({}));

      await service.signup(dtoWithAddress);

      expect(orgRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: dtoWithAddress.orgName,
          type: dtoWithAddress.orgType,
          email: dto.email,
          status: OrganizationStatus.ACTIVE,
          phone: dtoWithAddress.orgPhone,
          address: dtoWithAddress.orgAddress,
          city: dtoWithAddress.orgCity,
          country: dtoWithAddress.orgCountry,
          website: dtoWithAddress.orgWebsite,
        }),
        {},
      );
    });

    it('rolls back user and org creation when verification token creation fails', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      roleRepo.findByName.mockResolvedValue({
        id: 'role-1',
        name: 'organization_admin',
      });
      prisma.$transaction.mockRejectedValue(
        new Error('DB error in token create'),
      );

      await expect(service.signup(dto)).rejects.toThrow(
        'DB error in token create',
      );
    });
  });

  describe('login', () => {
    const dto = { email: 'test@example.com', password: 'password123' };

    it('throws UnauthorizedException when user not found', async () => {
      userRepo.findActiveByEmail.mockResolvedValue(null);
      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException when password is wrong', async () => {
      userRepo.findActiveByEmail.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        emailVerified: true,
        isActive: true,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);
      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException when email not verified', async () => {
      userRepo.findActiveByEmail.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        emailVerified: false,
        isActive: true,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException when account is deactivated', async () => {
      userRepo.findActiveByEmail.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        emailVerified: true,
        isActive: false,
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
    });

    it('allows login for a suspended org so it can reach the suspended screen', async () => {
      userRepo.findActiveByEmail.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        emailVerified: true,
        isActive: true,
        userType: 'ORGANIZATION',
        organization: { status: OrganizationStatus.SUSPENDED },
        organizationId: 'org-1',
        roleId: 'role-1',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login(dto);

      expect(tokenService.generateTokenPair).toHaveBeenCalledWith(
        'user-1',
        'ORGANIZATION',
        'org-1',
        'role-1',
      );
      expect(result.accessToken).toBe('at');
    });

    it('throws ForbiddenException when org is inactive', async () => {
      userRepo.findActiveByEmail.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        emailVerified: true,
        isActive: true,
        userType: 'ORGANIZATION',
        organization: { status: OrganizationStatus.INACTIVE },
        organizationId: 'org-1',
        roleId: 'role-1',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      await expect(service.login(dto)).rejects.toThrow(ForbiddenException);
    });

    it('delegates token generation to TokenService on successful login', async () => {
      userRepo.findActiveByEmail.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        emailVerified: true,
        isActive: true,
        userType: 'PLATFORM',
        organization: null,
        organizationId: null,
        roleId: 'role-1',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);

      const result = await service.login(dto);

      expect(tokenService.generateTokenPair).toHaveBeenCalledWith(
        'user-1',
        'PLATFORM',
        undefined,
        'role-1',
      );
      expect(result.accessToken).toBe('at');
      expect(result.refreshToken).toBe('rt');
    });

    it('issues no session when the second step is not satisfied', async () => {
      userRepo.findActiveByEmail.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        emailVerified: true,
        isActive: true,
        userType: 'PLATFORM',
        organization: null,
        organizationId: null,
        roleId: 'role-1',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      twoFactor.assertSecondFactor.mockRejectedValue(
        new ForbiddenException('TWO_FACTOR_REQUIRED'),
      );

      await expect(service.login(dto)).rejects.toThrow(ForbiddenException);
      expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
    });

    it('checks the password before the second step', async () => {
      userRepo.findActiveByEmail.mockResolvedValue({
        id: 'user-1',
        passwordHash: 'hash',
        emailVerified: true,
        isActive: true,
        userType: 'PLATFORM',
      });
      (bcrypt.compare as jest.Mock).mockResolvedValue(false);

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);
      expect(twoFactor.assertSecondFactor).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('delegates to TokenService.revokeUserTokens', async () => {
      await service.logout('user-1');
      expect(tokenService.revokeUserTokens).toHaveBeenCalledWith('user-1');
    });
  });

  describe('refresh', () => {
    it('throws UnauthorizedException when JWT verification fails', async () => {
      tokenService.verifyRefreshToken.mockImplementation(() => {
        throw new Error('expired');
      });
      await expect(service.refresh('bad-token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when stored token not found', async () => {
      tokenService.verifyRefreshToken.mockReturnValue({
        sub: 'user-1',
        jti: 'jti-1',
        userType: 'PLATFORM',
      });
      tokenService.findRefreshToken.mockResolvedValue(null);
      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when stored token is revoked', async () => {
      tokenService.verifyRefreshToken.mockReturnValue({
        sub: 'user-1',
        jti: 'jti-1',
        userType: 'PLATFORM',
      });
      tokenService.findRefreshToken.mockResolvedValue({
        id: 'rt-1',
        revokedAt: new Date(),
        expiresAt: new Date(Date.now() + 10_000),
        user: {
          id: 'user-1',
          userType: 'PLATFORM',
          organizationId: null,
          roleId: null,
        },
      });
      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when stored token is expired', async () => {
      tokenService.verifyRefreshToken.mockReturnValue({
        sub: 'user-1',
        jti: 'jti-1',
        userType: 'PLATFORM',
      });
      tokenService.findRefreshToken.mockResolvedValue({
        id: 'rt-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() - 10_000),
        user: {
          id: 'user-1',
          userType: 'PLATFORM',
          organizationId: null,
          roleId: null,
        },
      });
      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rotates tokens on valid refresh', async () => {
      tokenService.verifyRefreshToken.mockReturnValue({
        sub: 'user-1',
        jti: 'jti-1',
        userType: 'PLATFORM',
      });
      tokenService.findRefreshToken.mockResolvedValue({
        id: 'rt-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 100_000),
        user: {
          id: 'user-1',
          userType: 'PLATFORM',
          organizationId: null,
          roleId: 'role-1',
        },
      });
      tokenService.generateTokenPair.mockResolvedValue({
        accessToken: 'new-at',
        refreshToken: 'new-rt',
        user: { id: 'user-1' },
      });

      const result = await service.refresh('token');

      expect(result.accessToken).toBe('new-at');
      expect(tokenService.revokeToken).toHaveBeenCalledWith('rt-1');
      expect(tokenService.generateTokenPair).toHaveBeenCalledWith(
        'user-1',
        'PLATFORM',
        undefined,
        'role-1',
      );
    });
  });

  describe('verifyEmail', () => {
    it('delegates to VerificationService', async () => {
      verificationService.verifyEmail.mockResolvedValue({
        message: 'Email verified successfully',
      });
      const result = await service.verifyEmail('token');
      expect(verificationService.verifyEmail).toHaveBeenCalledWith('token');
      expect(result.message).toBe('Email verified successfully');
    });

    it('propagates errors from VerificationService', async () => {
      verificationService.verifyEmail.mockRejectedValue(
        new BadRequestException(),
      );
      await expect(service.verifyEmail('bad-token')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('forgotPassword', () => {
    it('delegates to PasswordService', async () => {
      passwordService.forgotPassword.mockResolvedValue({
        message: 'If an account...',
      });
      const result = await service.forgotPassword('test@example.com');
      expect(passwordService.forgotPassword).toHaveBeenCalledWith(
        'test@example.com',
      );
      expect(result.message).toContain('If an account');
    });
  });

  describe('resendVerificationEmail', () => {
    it('returns generic reply when user is not found', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      const result = await service.resendVerificationEmail('unknown@test.com');
      expect(result.message).toContain('not verified');
      expect(verificationTokenRepo.create).not.toHaveBeenCalled();
    });

    it('throws when the account is already verified', async () => {
      userRepo.findByEmail.mockResolvedValue({
        id: 'user-1',
        emailVerified: true,
      });
      await expect(
        service.resendVerificationEmail('test@example.com'),
      ).rejects.toThrow(ConflictException);
    });

    it('keeps existing valid tokens, clears expired ones and resends on a fresh streak', async () => {
      userRepo.findByEmail.mockResolvedValue({
        id: 'user-1',
        emailVerified: false,
        verificationResendCount: 0,
        verificationResendLastAt: null,
      });
      const result = await service.resendVerificationEmail('test@example.com');
      expect(verificationTokenRepo.deleteExpiredByUserId).toHaveBeenCalledWith(
        'user-1',
      );
      expect(userRepo.bumpVerificationResend).toHaveBeenCalledWith('user-1');
      expect(verificationTokenRepo.create).toHaveBeenCalledTimes(1);
      expect(emailService.sendVerificationEmail).toHaveBeenCalledWith(
        'test@example.com',
        expect.any(String),
      );
      // Next wait is the base 60s (1 request made).
      expect(result.retryAfterSeconds).toBe(60);
      expect(result.message).toContain('not verified');
    });

    it('throttles within the cooldown and reports an escalated wait', async () => {
      userRepo.findByEmail.mockResolvedValue({
        id: 'user-1',
        emailVerified: false,
        verificationResendCount: 1,
        verificationResendLastAt: new Date(),
      });
      const result = await service.resendVerificationEmail('test@example.com');
      expect(result.message).toContain('not verified');
      expect(userRepo.bumpVerificationResend).toHaveBeenCalledWith('user-1');
      expect(verificationTokenRepo.create).not.toHaveBeenCalled();
      expect(emailService.sendVerificationEmail).not.toHaveBeenCalled();
      // Escalation: 2 requests → 2 × base (120s).
      expect(result.retryAfterSeconds).toBe(120);
    });

    it('resets a stale streak after the max window passes', async () => {
      userRepo.findByEmail.mockResolvedValue({
        id: 'user-1',
        emailVerified: false,
        verificationResendCount: 12,
        verificationResendLastAt: new Date(Date.now() - 7 * 60 * 60 * 1000),
      });
      const result = await service.resendVerificationEmail('test@example.com');
      expect(userRepo.resetVerificationResend).toHaveBeenCalledWith('user-1');
      expect(verificationTokenRepo.create).toHaveBeenCalledTimes(1);
      expect(emailService.sendVerificationEmail).toHaveBeenCalled();
      expect(result.retryAfterSeconds).toBe(60);
    });
  });

  describe('resetPassword', () => {
    it('delegates to PasswordService', async () => {
      passwordService.resetPassword.mockResolvedValue({
        message: 'Password reset successfully',
      });
      const result = await service.resetPassword('token', 'newPass');
      expect(passwordService.resetPassword).toHaveBeenCalledWith(
        'token',
        'newPass',
      );
      expect(result.message).toBe('Password reset successfully');
    });
  });

  describe('cleanupExpiredTokens', () => {
    it('delegates to TokenService and returns counts', async () => {
      tokenService.cleanupExpiredTokens.mockResolvedValue({
        deletedRefresh: 3,
        deletedVerification: 1,
        deletedPasswordReset: 2,
      });

      const result = await service.cleanupExpiredTokens();

      expect(tokenService.cleanupExpiredTokens).toHaveBeenCalled();
      expect(result.deletedRefresh).toBe(3);
      expect(result.deletedVerification).toBe(1);
      expect(result.deletedPasswordReset).toBe(2);
    });
  });

  describe('getMe', () => {
    it('throws UnauthorizedException when user not found', async () => {
      userRepo.findActiveByIdWithProfile.mockResolvedValue(null);
      await expect(service.getMe('user-1')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('returns sanitized user without sensitive fields', async () => {
      userRepo.findActiveByIdWithProfile.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
        passwordHash: 'secret',
        createdAt: new Date(),
        refreshTokens: [],
        verificationTokens: [],
        passwordResetTokens: [],
        role: {
          id: 'r1',
          name: 'admin',
          scope: 'PLATFORM',
          rolePermissions: [],
        },
        organization: null,
      });

      const result = (await service.getMe('user-1')) as any;
      expect(result.passwordHash).toBeUndefined();
      expect(result.refreshTokens).toBeUndefined();
      expect(result.id).toBe('user-1');
    });
  });
});
