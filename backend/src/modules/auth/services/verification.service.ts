import { Injectable } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import { PrismaService } from '@/prisma/prisma.service';
import { hashToken } from '@/common/helpers/crypto.helpers';
import { UserRepository } from '@/repositories/user.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { NotificationService } from '@/modules/notification/notification.service';

@Injectable()
export class VerificationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly userRepo: UserRepository,
    private readonly verificationTokenRepo: VerificationTokenRepository,
    private readonly notifications: NotificationService,
  ) {}

  async verifyEmail(token: string): Promise<{ message: string }> {
    const tokenHash = hashToken(token);
    const stored = await this.verificationTokenRepo.findByHash(tokenHash);
    if (!stored || stored.expiresAt < new Date())
      raise('INVALID_VERIFICATION_TOKEN');
    await this.prisma.$transaction(async (tx) => {
      await this.userRepo.setEmailVerified(stored.userId, tx);
      await this.verificationTokenRepo.deleteById(stored.id, tx);
      await this.userRepo.resetVerificationResend(stored.userId, tx);
    });
    const user = await this.userRepo.findEmailById(stored.userId);
    if (user) {
      await this.notifications.notifyEmailVerified(
        user.id,
        user.organizationId ?? '',
        {},
      );
    }
    return { message: 'Email verified successfully' };
  }
}
