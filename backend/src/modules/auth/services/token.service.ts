import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { hashToken } from '@/common/helpers/crypto.helpers';
import { AUTH_CONSTANTS } from '@/common/constants/auth.constants';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { PasswordResetTokenRepository } from '@/repositories/password-reset-token.repository';
import type { JwtPayload } from '@/common/types/authenticated-user.type';

@Injectable()
export class TokenService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly refreshTokenRepo: RefreshTokenRepository,
    private readonly verificationTokenRepo: VerificationTokenRepository,
    private readonly passwordResetTokenRepo: PasswordResetTokenRepository,
  ) {}

  onApplicationBootstrap(): void {
    void this.cleanupExpiredTokens();
    setInterval(() => {
      void this.cleanupExpiredTokens();
    }, AUTH_CONSTANTS.CLEANUP_INTERVAL_MS);
  }

  async generateTokenPair(
    userId: string,
    userType: string,
    orgId?: string,
    roleId?: string,
  ) {
    const payload: JwtPayload = {
      sub: userId,
      userType: userType as 'PLATFORM' | 'ORGANIZATION',
    };
    if (orgId) payload.orgId = orgId;
    if (roleId) payload.roleId = roleId;

    const accessToken = this.jwtService.sign(payload, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      expiresIn: AUTH_CONSTANTS.ACCESS_TOKEN_EXPIRY,
    });

    const refreshJwtId = randomBytes(16).toString('hex');
    const refreshJwt = this.jwtService.sign(
      { sub: userId, jti: refreshJwtId, userType },
      {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: AUTH_CONSTANTS.REFRESH_TOKEN_EXPIRY,
      },
    );

    const jtiHash = hashToken(refreshJwtId);
    await this.refreshTokenRepo.create({
      userId,
      tokenHash: jtiHash,
      expiresAt: new Date(Date.now() + AUTH_CONSTANTS.REFRESH_TOKEN_TTL_MS),
    });

    return {
      accessToken,
      refreshToken: refreshJwt,
      user: { id: userId, userType, orgId, roleId },
    };
  }

  verifyRefreshToken(token: string): {
    sub: string;
    jti: string;
    userType: string;
  } {
    return this.jwtService.verify(token, {
      secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
    });
  }

  async findRefreshToken(jti: string, userId: string) {
    const jtiHash = hashToken(jti);
    return this.refreshTokenRepo.findByHashAndUser(jtiHash, userId);
  }

  async revokeToken(tokenId: string): Promise<void> {
    await this.refreshTokenRepo.revoke(tokenId);
  }

  async revokeUserTokens(userId: string): Promise<void> {
    await this.refreshTokenRepo.revokeAllForUser(userId);
  }

  async cleanupExpiredTokens(): Promise<{
    deletedRefresh: number;
    deletedVerification: number;
    deletedPasswordReset: number;
  }> {
    const [deletedRefresh, deletedVerification, deletedPasswordReset] =
      await Promise.all([
        this.refreshTokenRepo.deleteExpired(),
        this.verificationTokenRepo.deleteExpired(),
        this.passwordResetTokenRepo.deleteExpired(),
      ]);
    this.logger.log(
      `cleanupExpiredTokens: refresh=${deletedRefresh.count} verification=${deletedVerification.count} passwordReset=${deletedPasswordReset.count}`,
    );
    return {
      deletedRefresh: deletedRefresh.count,
      deletedVerification: deletedVerification.count,
      deletedPasswordReset: deletedPasswordReset.count,
    };
  }
}
