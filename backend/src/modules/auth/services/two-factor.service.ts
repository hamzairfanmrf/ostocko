import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
import { PrismaService } from '@/prisma/prisma.service';
import { raise } from '@/common/errors/app-errors';
import { generateTotpSecret, totpUri, verifyTotp } from '@/common/helpers/totp';

const RECOVERY_CODE_COUNT = 8;

export interface TwoFactorLoginResult {
  /** Present only on the login that completes enrolment — shown once. */
  recoveryCodes?: string[];
}

/**
 * Two-step login with an authenticator app (TOTP).
 *
 * Mandatory for platform admins: an admin without it is walked through
 * enrolment during login and gets no session until a first code is verified.
 */
@Injectable()
export class TwoFactorService {
  private readonly logger = new Logger(TwoFactorService.name);
  private readonly key: Buffer;
  private readonly requiredForPlatform: boolean;
  private readonly issuer: string;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const keyMaterial =
      config.get<string>('TWO_FACTOR_ENCRYPTION_KEY')?.trim() ||
      config.get<string>('JWT_SECRET') ||
      '';
    this.key = createHash('sha256').update(`2fa:${keyMaterial}`).digest();
    this.requiredForPlatform =
      (config.get<string>('ADMIN_2FA_REQUIRED') ?? 'true')
        .trim()
        .toLowerCase() !== 'false';
    this.issuer = config.get<string>('TWO_FACTOR_ISSUER')?.trim() || 'Ostocko';
    if (!this.requiredForPlatform) {
      this.logger.warn(
        'ADMIN_2FA_REQUIRED=false — platform admins can sign in with a password only. Do not use this in production.',
      );
    }
  }

  /**
   * Called after the password has been verified. Returns normally when the
   * login may proceed; otherwise throws the step the client must show next:
   *  - TWO_FACTOR_SETUP_REQUIRED (with the secret + QR link) — first login
   *  - TWO_FACTOR_REQUIRED — ask for a code
   *  - TWO_FACTOR_INVALID — wrong / expired / reused code
   */
  async assertSecondFactor(
    user: { id: string; email: string; userType: string },
    code: string | undefined,
  ): Promise<TwoFactorLoginResult> {
    const record = await this.prisma.userTwoFactor.findUnique({
      where: { userId: user.id },
    });
    const enrolled = Boolean(record?.enabledAt);

    if (!enrolled) {
      // Org users are never forced; platform admins are, unless switched off.
      if (user.userType !== 'PLATFORM' || !this.requiredForPlatform) return {};
      return this.enrol(user, record, code);
    }

    const trimmed = code?.trim();
    if (!trimmed) raise('TWO_FACTOR_REQUIRED');

    const secret = this.decrypt(record!.secret);
    const step = verifyTotp(secret, trimmed, {
      lastUsedStep: record!.lastUsedStep,
    });
    if (step != null) {
      await this.prisma.userTwoFactor.update({
        where: { userId: user.id },
        data: { lastUsedStep: step },
      });
      return {};
    }

    // Not a valid app code — maybe a one-time recovery code.
    const hash = hashRecoveryCode(trimmed);
    if (record!.recoveryCodes.includes(hash)) {
      await this.prisma.userTwoFactor.update({
        where: { userId: user.id },
        data: {
          recoveryCodes: record!.recoveryCodes.filter((c) => c !== hash),
        },
      });
      this.logger.warn(`Recovery code used for user ${user.id}`);
      return {};
    }
    raise('TWO_FACTOR_INVALID');
  }

  private async enrol(
    user: { id: string; email: string },
    record: { secret: string } | null,
    code: string | undefined,
  ): Promise<TwoFactorLoginResult> {
    // Keep the same pending secret across attempts so a QR code that was
    // already scanned stays valid.
    const secret = record ? this.decrypt(record.secret) : generateTotpSecret();
    if (!record) {
      await this.prisma.userTwoFactor.create({
        data: { userId: user.id, secret: this.encrypt(secret) },
      });
    }

    const trimmed = code?.trim();
    if (!trimmed) {
      raise('TWO_FACTOR_SETUP_REQUIRED', {
        details: {
          secret,
          otpauthUrl: totpUri(secret, user.email, this.issuer),
        },
      });
    }

    const step = verifyTotp(secret, trimmed);
    if (step == null) raise('TWO_FACTOR_INVALID');

    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
      generateRecoveryCode(),
    );
    await this.prisma.userTwoFactor.update({
      where: { userId: user.id },
      data: {
        enabledAt: new Date(),
        lastUsedStep: step,
        recoveryCodes: recoveryCodes.map(hashRecoveryCode),
      },
    });
    this.logger.log(`Two-step login enabled for user ${user.id}`);
    return { recoveryCodes };
  }

  /** Removes a user's second factor; they re-enrol on their next login. */
  async reset(userId: string): Promise<void> {
    await this.prisma.userTwoFactor.deleteMany({ where: { userId } });
  }

  async isEnabled(userId: string): Promise<boolean> {
    const record = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
      select: { enabledAt: true },
    });
    return Boolean(record?.enabledAt);
  }

  // AES-256-GCM: iv.tag.ciphertext, base64url.
  private encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), data]
      .map((b) => b.toString('base64url'))
      .join('.');
  }

  private decrypt(stored: string): string {
    const [iv, tag, data] = stored
      .split('.')
      .map((p) => Buffer.from(p, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      'utf8',
    );
  }
}

/** Ten characters, shown as XXXXX-XXXXX, without look-alike letters. */
function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(10);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  return `${chars.slice(0, 5).join('')}-${chars.slice(5).join('')}`;
}

function hashRecoveryCode(code: string): string {
  const normalized = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return createHash('sha256').update(normalized).digest('hex');
}
