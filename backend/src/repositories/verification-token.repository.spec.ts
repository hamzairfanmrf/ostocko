import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { VerificationTokenRepository } from './verification-token.repository';

describe('VerificationTokenRepository', () => {
  let repo: VerificationTokenRepository;
  let prisma: {
    verificationToken: {
      create: jest.Mock;
      findFirst: jest.Mock;
      delete: jest.Mock;
      deleteMany: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      verificationToken: {
        create: jest.fn(),
        findFirst: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VerificationTokenRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(VerificationTokenRepository);
  });

  describe('create', () => {
    it('creates a token', async () => {
      const data = { userId: 'u1', tokenHash: 'hash', expiresAt: new Date() };
      const created = { id: 'vt1', ...data };
      prisma.verificationToken.create.mockResolvedValue(created);
      await expect(repo.create(data)).resolves.toEqual(created);
    });

    it('uses transaction client', async () => {
      const tx = {
        verificationToken: { create: jest.fn().mockResolvedValue('ok') },
      };
      await repo.create(
        { userId: 'u1', tokenHash: 'h', expiresAt: new Date() },
        tx as any,
      );
      expect(tx.verificationToken.create).toHaveBeenCalled();
    });
  });

  describe('findByHash', () => {
    it('returns null when not found', async () => {
      prisma.verificationToken.findFirst.mockResolvedValue(null);
      await expect(repo.findByHash('hash')).resolves.toBeNull();
    });

    it('returns token when found', async () => {
      const token = { id: 'vt1' };
      prisma.verificationToken.findFirst.mockResolvedValue(token);
      await expect(repo.findByHash('hash')).resolves.toEqual(token);
    });
  });

  describe('findLatestValidByUserId', () => {
    it('returns null when no valid token exists', async () => {
      prisma.verificationToken.findFirst.mockResolvedValue(null);
      await expect(repo.findLatestValidByUserId('u1')).resolves.toBeNull();
    });

    it('returns the most recent unexpired token for the user', async () => {
      const token = { id: 'vt1', createdAt: new Date() };
      prisma.verificationToken.findFirst.mockResolvedValue(token);
      await expect(repo.findLatestValidByUserId('u1')).resolves.toEqual(token);
      expect(prisma.verificationToken.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'u1',
            expiresAt: { gt: expect.any(Date) },
          }),
          orderBy: { createdAt: 'desc' },
        }),
      );
    });
  });

  describe('deleteById', () => {
    it('deletes by id', async () => {
      await repo.deleteById('vt1');
      expect(prisma.verificationToken.delete).toHaveBeenCalledWith({
        where: { id: 'vt1' },
      });
    });
  });

  describe('deleteExpiredByUserId', () => {
    it('deletes only expired tokens for the user', async () => {
      prisma.verificationToken.deleteMany.mockResolvedValue({ count: 2 });
      await expect(repo.deleteExpiredByUserId('u1')).resolves.toEqual({
        count: 2,
      });
      expect(prisma.verificationToken.deleteMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: 'u1',
            expiresAt: { lt: expect.any(Date) },
          }),
        }),
      );
    });
  });

  describe('deleteExpired', () => {
    it('deletes expired tokens', async () => {
      prisma.verificationToken.deleteMany.mockResolvedValue({ count: 3 });
      await expect(repo.deleteExpired()).resolves.toEqual({ count: 3 });
    });
  });
});
