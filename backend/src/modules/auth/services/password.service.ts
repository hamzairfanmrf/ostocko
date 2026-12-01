import { Injectable } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/modules/email/email.service';
import { generateToken, hashToken } from '@/common/helpers/crypto.helpers';
import { AUTH_CONSTANTS } from '@/common/constants/auth.constants';
import { UserRepository } from '@/repositories/user.repository';
import { PasswordResetTokenRepository } from '@/repositories/password-reset-token.repository';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';

@Injectable()
export class PasswordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly userRepo: UserRepository,
    private readonly passwordResetTokenRepo: PasswordResetTokenRepository,
    private readonly refreshTokenRepo: RefreshTokenRepository,
  ) {}

  async forgotPassword(email: string): Promise<{ message: string }> {
    const GENERIC_REPLY = {
      message:
        'If an account with that email exists, a reset link has been sent.',
    };

    const user = await this.userRepo.findByEmail(email);
    if (!user) return GENERIC_REPLY;

    await this.passwordResetTokenRepo.deleteForUser(user.id);

    const token = generateToken();
    const tokenHash = hashToken(token);
    await this.passwordResetTokenRepo.create({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(
        Date.now() + AUTH_CONSTANTS.PASSWORD_RESET_TOKEN_TTL_MS,
      ),
    });

    await this.emailService.sendPasswordResetEmail(email, token);

    return GENERIC_REPLY;
  }

  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    const tokenHash = hashToken(token);
    const stored = await this.passwordResetTokenRepo.findByHash(tokenHash);
    if (!stored || stored.expiresAt < new Date()) raise('INVALID_RESET_TOKEN');

    const passwordHash = await bcrypt.hash(
      newPassword,
      AUTH_CONSTANTS.BCRYPT_ROUNDS,
    );

    await this.prisma.$transaction(async (tx) => {
      await this.userRepo.updatePassword(stored.userId, passwordHash, tx);
      await this.passwordResetTokenRepo.deleteById(stored.id, tx);
      await this.refreshTokenRepo.revokeAllForUser(stored.userId, tx);
    });

    return { message: 'Password reset successfully' };
  }
}
