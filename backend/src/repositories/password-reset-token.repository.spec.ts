import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { PasswordResetTokenRepository } from './password-reset-token.repository';

describe('PasswordResetTokenRepository', () => {
  let repo: PasswordResetTokenRepository;
  let prisma: {
    passwordResetToken: {
      create: jest.Mock;
      findUnique: jest.Mock;
      deleteMany: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      passwordResetToken: {
        create: jest.fn(),
        findUnique: jest.fn(),
        deleteMany: jest.fn(),
        delete: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PasswordResetTokenRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repo = module.get(PasswordResetTokenRepository);
  });

  describe('create', () => {
    it('creates a token', async () => {
      const data = { userId: 'u1', tokenHash: 'hash', expiresAt: new Date() };
      const created = { id: 'prt1', ...data };
      prisma.passwordResetToken.create.mockResolvedValue(created);
      await expect(repo.create(data)).resolves.toEqual(created);
      expect(prisma.passwordResetToken.create).toHaveBeenCalledWith({ data });
    });
  });

  describe('findByHash', () => {
    it('returns null when not found', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue(null);
      await expect(repo.findByHash('hash')).resolves.toBeNull();
    });

    it('returns token when found', async () => {
      const token = { id: 'prt1' };
      prisma.passwordResetToken.findUnique.mockResolvedValue(token);
      await expect(repo.findByHash('hash')).resolves.toEqual(token);
    });
  });

  describe('deleteForUser', () => {
    it('deletes all tokens for a user', async () => {
      await repo.deleteForUser('u1');
      expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
        where: { userId: 'u1' },
      });
    });
  });

  describe('deleteById', () => {
    it('deletes by id', async () => {
      await repo.deleteById('prt1');
      expect(prisma.passwordResetToken.delete).toHaveBeenCalledWith({
        where: { id: 'prt1' },
      });
    });
  });

  describe('deleteExpired', () => {
    it('deletes expired tokens', async () => {
      prisma.passwordResetToken.deleteMany.mockResolvedValue({ count: 2 });
      await expect(repo.deleteExpired()).resolves.toEqual({ count: 2 });
    });
  });
});
