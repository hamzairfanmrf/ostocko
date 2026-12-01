import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { RefreshTokenRepository } from './refresh-token.repository';

describe('RefreshTokenRepository', () => {
  let repo: RefreshTokenRepository;
  let prisma: {
    refreshToken: {
      create: jest.Mock;
      findFirst: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      deleteMany: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      refreshToken: {
        create: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RefreshTokenRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(RefreshTokenRepository);
  });

  describe('create', () => {
    it('creates a refresh token', async () => {
      const data = { userId: 'u1', tokenHash: 'hash', expiresAt: new Date() };
      const created = { id: 'rt1', ...data };
      prisma.refreshToken.create.mockResolvedValue(created);
      await expect(repo.create(data)).resolves.toEqual(created);
      expect(prisma.refreshToken.create).toHaveBeenCalledWith({ data });
    });

    it('uses transaction client when provided', async () => {
      const tx = {
        refreshToken: { create: jest.fn().mockResolvedValue('ok') },
      };
      const data = { userId: 'u1', tokenHash: 'hash', expiresAt: new Date() };
      await repo.create(data, tx as any);
      expect(tx.refreshToken.create).toHaveBeenCalledWith({ data });
    });
  });

  describe('findByHashAndUser', () => {
    it('returns null when not found', async () => {
      prisma.refreshToken.findFirst.mockResolvedValue(null);
      await expect(repo.findByHashAndUser('hash', 'u1')).resolves.toBeNull();
    });

    it('returns token with user when found', async () => {
      const token = { id: 'rt1', user: { organization: {}, role: {} } };
      prisma.refreshToken.findFirst.mockResolvedValue(token);
      await expect(repo.findByHashAndUser('hash', 'u1')).resolves.toEqual(
        token,
      );
    });
  });

  describe('revoke', () => {
    it('sets revokedAt', async () => {
      await repo.revoke('rt1');
      expect(prisma.refreshToken.update).toHaveBeenCalledWith({
        where: { id: 'rt1' },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe('revokeAllForUser', () => {
    it('revokes all active tokens for user', async () => {
      await repo.revokeAllForUser('u1');
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { userId: 'u1', revokedAt: null },
        data: { revokedAt: expect.any(Date) },
      });
    });
  });

  describe('deleteExpired', () => {
    it('deletes expired tokens', async () => {
      prisma.refreshToken.deleteMany.mockResolvedValue({ count: 5 });
      await expect(repo.deleteExpired()).resolves.toEqual({ count: 5 });
    });
  });
});
