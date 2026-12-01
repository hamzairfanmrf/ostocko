import { Test, TestingModule } from '@nestjs/testing';
import { VerificationService } from './verification.service';
import { PrismaService } from '@/prisma/prisma.service';
import { BadRequestException } from '@nestjs/common';
import { UserRepository } from '@/repositories/user.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { NotificationService } from '@/modules/notification/notification.service';

describe('VerificationService', () => {
  let service: VerificationService;
  let prisma: any;
  let userRepo: {
    setEmailVerified: jest.Mock;
    resetVerificationResend: jest.Mock;
    findEmailById: jest.Mock;
  };
  let verificationTokenRepo: {
    findByHash: jest.Mock;
    deleteById: jest.Mock;
  };

  beforeEach(async () => {
    prisma = { $transaction: jest.fn() };
    userRepo = {
      setEmailVerified: jest.fn().mockResolvedValue(undefined),
      resetVerificationResend: jest.fn().mockResolvedValue(undefined),
      findEmailById: jest.fn().mockResolvedValue(null),
    };
    verificationTokenRepo = {
      findByHash: jest.fn(),
      deleteById: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificationService,
        { provide: PrismaService, useValue: prisma },
        { provide: UserRepository, useValue: userRepo },
        {
          provide: VerificationTokenRepository,
          useValue: verificationTokenRepo,
        },
        {
          provide: NotificationService,
          useValue: {
            notifyEmailVerified: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get<VerificationService>(VerificationService);
  });

  describe('verifyEmail', () => {
    it('throws BadRequestException when token not found', async () => {
      verificationTokenRepo.findByHash.mockResolvedValue(null);
      await expect(service.verifyEmail('bad-token')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws BadRequestException when token is expired', async () => {
      verificationTokenRepo.findByHash.mockResolvedValue({
        id: 'vt-1',
        userId: 'user-1',
        tokenHash: 'hash',
        expiresAt: new Date(Date.now() - 10_000),
      });
      await expect(service.verifyEmail('expired-token')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('marks email as verified and deletes token in a transaction', async () => {
      verificationTokenRepo.findByHash.mockResolvedValue({
        id: 'vt-1',
        userId: 'user-1',
        tokenHash: 'hash',
        expiresAt: new Date(Date.now() + 10_000),
      });
      prisma.$transaction.mockImplementation((fn: any) => fn({}));

      const result = await service.verifyEmail('valid-token');

      expect(result.message).toBe('Email verified successfully');
      expect(prisma.$transaction).toHaveBeenCalled();
    });
  });
});
