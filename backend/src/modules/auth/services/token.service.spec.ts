import { Test, TestingModule } from '@nestjs/testing';
import { TokenService } from './token.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { PasswordResetTokenRepository } from '@/repositories/password-reset-token.repository';

describe('TokenService', () => {
  let service: TokenService;
  let jwtService: jest.Mocked<JwtService>;
  let refreshTokenRepo: {
    create: jest.Mock;
    findByHashAndUser: jest.Mock;
    revoke: jest.Mock;
    revokeAllForUser: jest.Mock;
    deleteExpired: jest.Mock;
  };
  let verificationTokenRepo: { deleteExpired: jest.Mock };
  let passwordResetTokenRepo: { deleteExpired: jest.Mock };

  beforeEach(async () => {
    refreshTokenRepo = {
      create: jest.fn(),
      findByHashAndUser: jest.fn(),
      revoke: jest.fn().mockResolvedValue(undefined),
      revokeAllForUser: jest.fn().mockResolvedValue(undefined),
      deleteExpired: jest.fn(),
    };
    verificationTokenRepo = { deleteExpired: jest.fn() };
    passwordResetTokenRepo = { deleteExpired: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TokenService,
        {
          provide: JwtService,
          useValue: {
            sign: jest.fn().mockReturnValue('signed-token'),
            verify: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: { getOrThrow: jest.fn().mockReturnValue('secret') },
        },
        { provide: RefreshTokenRepository, useValue: refreshTokenRepo },
        {
          provide: VerificationTokenRepository,
          useValue: verificationTokenRepo,
        },
        {
          provide: PasswordResetTokenRepository,
          useValue: passwordResetTokenRepo,
        },
      ],
    }).compile();

    service = module.get<TokenService>(TokenService);
    jwtService = module.get(JwtService);
  });

  describe('generateTokenPair', () => {
    it('creates access + refresh tokens and stores hash in DB', async () => {
      refreshTokenRepo.create.mockResolvedValue({});

      const result = await service.generateTokenPair(
        'user-1',
        'PLATFORM',
        'org-1',
        'role-1',
      );

      expect(result.accessToken).toBe('signed-token');
      expect(result.refreshToken).toBe('signed-token');
      expect(refreshTokenRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ userId: 'user-1' }),
      );
    });
  });

  describe('verifyRefreshToken', () => {
    it('verifies JWT with refresh secret', () => {
      jwtService.verify.mockReturnValue({
        sub: 'user-1',
        jti: 'jti-1',
        userType: 'PLATFORM',
      });
      const payload = service.verifyRefreshToken('token');
      expect(payload.sub).toBe('user-1');
      expect(payload.jti).toBe('jti-1');
    });

    it('throws when token is invalid', () => {
      jwtService.verify.mockImplementation(() => {
        throw new Error('invalid');
      });
      expect(() => service.verifyRefreshToken('bad')).toThrow();
    });
  });

  describe('findRefreshToken', () => {
    it('looks up token by hashed jti and userId', async () => {
      refreshTokenRepo.findByHashAndUser.mockResolvedValue({ id: 'rt-1' });
      const result = await service.findRefreshToken('jti-1', 'user-1');
      expect(result).toEqual({ id: 'rt-1' });
      expect(refreshTokenRepo.findByHashAndUser).toHaveBeenCalledWith(
        expect.any(String),
        'user-1',
      );
    });
  });

  describe('revokeToken', () => {
    it('marks a single token as revoked', async () => {
      await service.revokeToken('rt-1');
      expect(refreshTokenRepo.revoke).toHaveBeenCalledWith('rt-1');
    });
  });

  describe('revokeUserTokens', () => {
    it('revokes all active tokens for a user', async () => {
      await service.revokeUserTokens('user-1');
      expect(refreshTokenRepo.revokeAllForUser).toHaveBeenCalledWith('user-1');
    });
  });

  describe('cleanupExpiredTokens', () => {
    it('deletes expired tokens from all three tables and returns counts', async () => {
      refreshTokenRepo.deleteExpired.mockResolvedValue({ count: 3 });
      verificationTokenRepo.deleteExpired.mockResolvedValue({ count: 1 });
      passwordResetTokenRepo.deleteExpired.mockResolvedValue({ count: 2 });

      const result = await service.cleanupExpiredTokens();

      expect(result.deletedRefresh).toBe(3);
      expect(result.deletedVerification).toBe(1);
      expect(result.deletedPasswordReset).toBe(2);
      expect(refreshTokenRepo.deleteExpired).toHaveBeenCalled();
      expect(verificationTokenRepo.deleteExpired).toHaveBeenCalled();
      expect(passwordResetTokenRepo.deleteExpired).toHaveBeenCalled();
    });
  });

  describe('onApplicationBootstrap', () => {
    it('runs cleanup immediately on boot and again after 24 h', () => {
      jest.useFakeTimers();
      const cleanupSpy = jest
        .spyOn(service, 'cleanupExpiredTokens')
        .mockResolvedValue({
          deletedRefresh: 0,
          deletedVerification: 0,
          deletedPasswordReset: 0,
        });

      service.onApplicationBootstrap();

      expect(cleanupSpy).toHaveBeenCalledTimes(1);

      jest.advanceTimersByTime(24 * 60 * 60 * 1000);
      expect(cleanupSpy).toHaveBeenCalledTimes(2);

      jest.useRealTimers();
    });
  });
});
