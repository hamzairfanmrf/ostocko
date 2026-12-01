import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type { Tx } from './types';

@Injectable()
export class VerificationTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: { userId: string; tokenHash: string; expiresAt: Date },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.verificationToken.create({ data });
  }

  async findByHash(tokenHash: string) {
    return (
      (await this.prisma.verificationToken.findFirst({
        where: { tokenHash },
      })) ?? null
    );
  }

  async findLatestValidByUserId(userId: string) {
    return (
      (await this.prisma.verificationToken.findFirst({
        where: { userId, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      })) ?? null
    );
  }

  async deleteById(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.verificationToken.delete({ where: { id } });
  }

  /** Delete only expired tokens for a user — valid links are left intact. */
  async deleteExpiredByUserId(
    userId: string,
    tx?: Tx,
  ): Promise<{ count: number }> {
    const client = tx ?? this.prisma;
    return client.verificationToken.deleteMany({
      where: { userId, expiresAt: { lt: new Date() } },
    });
  }

  async deleteExpired(tx?: Tx): Promise<{ count: number }> {
    const client = tx ?? this.prisma;
    return client.verificationToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }
}
