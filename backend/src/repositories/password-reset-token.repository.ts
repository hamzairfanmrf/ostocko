import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import type { Tx } from './types';

@Injectable()
export class PasswordResetTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    data: { userId: string; tokenHash: string; expiresAt: Date },
    tx?: Tx,
  ) {
    const client = tx ?? this.prisma;
    return client.passwordResetToken.create({ data });
  }

  async findByHash(tokenHash: string) {
    return (
      (await this.prisma.passwordResetToken.findUnique({
        where: { tokenHash },
      })) ?? null
    );
  }

  async deleteForUser(userId: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.passwordResetToken.deleteMany({ where: { userId } });
  }

  async deleteById(id: string, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    await client.passwordResetToken.delete({ where: { id } });
  }

  async deleteExpired(tx?: Tx): Promise<{ count: number }> {
    const client = tx ?? this.prisma;
    return client.passwordResetToken.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }
}
