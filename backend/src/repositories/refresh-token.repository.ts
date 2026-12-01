import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type { Tx } from './types';

@Injectable()
export class RefreshTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: { userId: string; tokenHash: string; expiresAt: Date },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.refreshToken.create({ data });
  }

  async findByHashAndUser(tokenHash: string, userId: string) {
    return (
      (await this.prisma.refreshToken.findFirst({
        where: { tokenHash, userId },
        include: { user: { include: { organization: true, role: true } } },
      })) ?? null
    );
  }

  async revoke(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async deleteExpired(tx?: Tx): Promise<{ count: number }> {
    const client = tx ?? this.prisma;
    return client.refreshToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }
}
