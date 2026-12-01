import { Test, TestingModule } from '@nestjs/testing';
import { PasswordService } from './password.service';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/modules/email/email.service';
import { BadRequestException } from '@nestjs/common';
import { UserRepository } from '@/repositories/user.repository';
import { PasswordResetTokenRepository } from '@/repositories/password-reset-token.repository';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed-password'),
}));

describe('PasswordService', () => {
  let service: PasswordService;
  let prisma: any;
  let emailService: jest.Mocked<EmailService>;
  let userRepo: { findByEmail: jest.Mock; updatePassword: jest.Mock };
  let passwordResetTokenRepo: {
    deleteForUser: jest.Mock;
    create: jest.Mock;
    findByHash: jest.Mock;
    deleteById: jest.Mock;
  };
  let refreshTokenRepo: { revokeAllForUser: jest.Mock };

  beforeEach(async () => {
    prisma = { $transaction: jest.fn() };
    userRepo = {
      findByEmail: jest.fn(),
      updatePassword: jest.fn().mockResolvedValue(undefined),
    };
    passwordResetTokenRepo = {
      deleteForUser: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue({}),
      findByHash: jest.fn(),
      deleteById: jest.fn().mockResolvedValue(undefined),
    };
    refreshTokenRepo = {
      revokeAllForUser: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: EmailService,
          useValue: {
            sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
          },
        },
        { provide: UserRepository, useValue: userRepo },
        {
          provide: PasswordResetTokenRepository,
          useValue: passwordResetTokenRepo,
        },
        { provide: RefreshTokenRepository, useValue: refreshTokenRepo },
      ],
    }).compile();

    service = module.get<PasswordService>(PasswordService);
    emailService = module.get(EmailService);
  });

  describe('forgotPassword', () => {
    it('returns same generic message whether user exists or not', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      const result = await service.forgotPassword('unknown@example.com');
      expect(result.message).toContain('If an account');
    });

    it('sends reset email when user exists', async () => {
      userRepo.findByEmail.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
      });

      await service.forgotPassword('test@example.com');

      expect(emailService.sendPasswordResetEmail).toHaveBeenCalledWith(
        'test@example.com',
        expect.any(String),
      );
    });

    it('invalidates previous reset tokens before issuing a new one', async () => {
      userRepo.findByEmail.mockResolvedValue({
        id: 'user-1',
        email: 'test@example.com',
      });

      await service.forgotPassword('test@example.com');

      const deleteOrder =
        passwordResetTokenRepo.deleteForUser.mock.invocationCallOrder[0];
      const createOrder =
        passwordResetTokenRepo.create.mock.invocationCallOrder[0];
      expect(deleteOrder).toBeLessThan(createOrder);
      expect(passwordResetTokenRepo.deleteForUser).toHaveBeenCalledWith(
        'user-1',
      );
    });
  });

  describe('resetPassword', () => {
    it('throws BadRequestException when reset token not found', async () => {
      passwordResetTokenRepo.findByHash.mockResolvedValue(null);
      await expect(
        service.resetPassword('bad-token', 'newpass'),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException when reset token is expired', async () => {
      passwordResetTokenRepo.findByHash.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-1',
        expiresAt: new Date(Date.now() - 5_000),
      });
      await expect(
        service.resetPassword('expired-token', 'newpass'),
      ).rejects.toThrow(BadRequestException);
    });

    it('updates password and revokes refresh tokens in a transaction', async () => {
      passwordResetTokenRepo.findByHash.mockResolvedValue({
        id: 'rt-1',
        userId: 'user-1',
        expiresAt: new Date(Date.now() + 5_000),
      });
      prisma.$transaction.mockImplementation((fn: any) => fn({}));

      const result = await service.resetPassword(
        'valid-token',
        'newPassword123',
      );
      expect(result.message).toBe('Password reset successfully');
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});
