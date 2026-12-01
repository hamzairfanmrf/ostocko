import { Injectable, Logger } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '@/prisma/prisma.service';
import { EmailService } from '@/modules/email/email.service';
import { OrganizationStatus } from '@db';
import { generateToken, hashToken } from '@/common/helpers/crypto.helpers';
import {
  AUTH_CONSTANTS,
  verificationResendCooldownMs,
} from '@/common/constants/auth.constants';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { TokenService } from './services/token.service';
import { PasswordService } from './services/password.service';
import { VerificationService } from './services/verification.service';
import { TwoFactorService } from './services/two-factor.service';
import { OrganizationInviteRepository } from '@/repositories/organization-invite.repository';
import { isUniqueViolation } from '@/common/errors/prisma-errors';
import { NotificationService } from '@/modules/notification/notification.service';
import type { SignupDto } from './dto/signup.dto';
import type { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly settingsCache: SettingsCacheService,
    private readonly tokenService: TokenService,
    private readonly passwordService: PasswordService,
    private readonly verificationService: VerificationService,
    private readonly userRepo: UserRepository,
    private readonly orgRepo: OrganizationRepository,
    private readonly roleRepo: RoleRepository,
    private readonly verificationTokenRepo: VerificationTokenRepository,
    private readonly orgInviteRepo: OrganizationInviteRepository,
    private readonly notifications: NotificationService,
    private readonly twoFactor: TwoFactorService,
  ) {}

  async signup(dto: SignupDto): Promise<{ message: string }> {
    // Check if self-registration is allowed
    const settings = await this.settingsCache.getSettings();
    if (!settings.allowSelfRegistration) {
      raise('SELF_REGISTRATION_DISABLED');
    }

    // Check maintenance mode
    if (settings.maintenanceMode) {
      raise('MAINTENANCE_MODE');
    }

    const existing = await this.userRepo.findByEmail(dto.email);
    if (existing) raise('EMAIL_ALREADY_EXISTS');

    // Organization invitation flow — validate the invite and use the type it
    // was created with, regardless of what the client sent.
    let inviteRecord: Awaited<
      ReturnType<OrganizationInviteRepository['findByHash']>
    > = null;
    if (dto.inviteToken) {
      const invite = await this.findAndValidateOrgInvite(
        hashToken(dto.inviteToken),
      );
      if (invite.email.toLowerCase() !== dto.email.toLowerCase()) {
        raise('ORG_INVITE_EMAIL_MISMATCH');
      }
      inviteRecord = invite;
    }
    const orgType = inviteRecord ? inviteRecord.organizationType : dto.orgType;

    const orgRole = await this.roleRepo.findByName('organization_admin');
    if (!orgRole) raise('ROLE_CONFIG_MISSING');

    const passwordHash = await bcrypt.hash(
      dto.password,
      AUTH_CONSTANTS.BCRYPT_ROUNDS,
    );
    const slug = dto.orgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    // Proper uniqueness checks before hitting the DB transaction
    // so the client gets a specific error instead of generic P2002
    const existingOrgBySlug = await this.orgRepo.findBySlug(slug);
    if (existingOrgBySlug) raise('ORG_NAME_ALREADY_EXISTS');

    const existingOrgByEmail = await this.orgRepo.findByEmail(dto.email);
    if (existingOrgByEmail) raise('ORG_EMAIL_ALREADY_EXISTS');

    let user: Awaited<ReturnType<UserRepository['create']>>;
    let token: string | null;
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const org = await this.orgRepo.create(
          {
            name: dto.orgName,
            slug,
            type: orgType,
            email: dto.email,
            status: OrganizationStatus.ACTIVE,
            currency: 'USD',
            ...(orgType === 'SUPPLIER' && { discoveryScope: 'CITY' }),
            ...(dto.orgPhone && { phone: dto.orgPhone }),
            ...(dto.orgAddress && { address: dto.orgAddress }),
            ...(dto.orgCity && { city: dto.orgCity }),
            ...(dto.orgMunicipality && { municipality: dto.orgMunicipality }),
            ...(dto.orgState && { state: dto.orgState }),
            ...(dto.orgCountry && { country: dto.orgCountry }),
            ...(dto.orgPinCode && { pinCode: dto.orgPinCode }),
            ...(dto.orgWebsite && { website: dto.orgWebsite }),
            ...(dto.contactPerson && { contactPerson: dto.contactPerson }),
            ...(dto.contactEmail && { contactEmail: dto.contactEmail }),
            ...(dto.contactPhone && { contactPhone: dto.contactPhone }),
            // Keep the inviter link on the org itself so the platform can list
            // "orgs I brought in" (e.g. my suppliers) without joining invites.
            ...(inviteRecord && {
              referredByOrgId: inviteRecord.invitedByOrgId,
            }),
          },
          tx,
        );

        const user = await this.userRepo.create(
          {
            email: dto.email,
            passwordHash,
            firstName: dto.firstName,
            lastName: dto.lastName,
            userType: 'ORGANIZATION',
            roleId: orgRole.id,
            organizationId: org.id,
            isActive: true,
          },
          tx,
        );

        await this.orgRepo.updateOwner(org.id, user.id, tx);

        if (inviteRecord) {
          // Consume the used link plus any other pending invites for this
          // email — multiple orgs can invite the same address, and none of
          // them should keep a phantom pending once the org has registered.
          await this.orgInviteRepo.acceptAllPendingForEmail(dto.email, tx);
        }

        // Only create verification token if email verification is required
        let token: string | null = null;
        if (settings.requireEmailVerification) {
          token = generateToken();
          const tokenHash = hashToken(token);
          await this.verificationTokenRepo.create(
            {
              userId: user.id,
              tokenHash,
              expiresAt: new Date(
                Date.now() + AUTH_CONSTANTS.VERIFICATION_TOKEN_TTL_MS,
              ),
            },
            tx,
          );
        }

        return { user, token };
      });
      user = result.user;
      token = result.token;
    } catch (err) {
      if (isUniqueViolation(err as unknown)) {
        const target = (
          err as unknown as { meta?: { target?: unknown; modelName?: unknown } }
        ).meta?.target;
        const fieldList = Array.isArray(target)
          ? (target as string[]).join(',')
          : typeof target === 'string'
            ? target
            : '';
        const lower = fieldList.toLowerCase();
        const rawModel = (err as unknown as { meta?: { modelName?: unknown } })
          .meta?.modelName;
        const model =
          typeof rawModel === 'string' ? rawModel.toLowerCase() : '';
        if (lower.includes('slug')) raise('ORG_NAME_ALREADY_EXISTS');
        if (lower.includes('tax')) raise('ORG_TAX_ID_ALREADY_EXISTS');
        if (lower.includes('email')) {
          if (model.includes('organization')) raise('ORG_EMAIL_ALREADY_EXISTS');
          raise('EMAIL_ALREADY_EXISTS');
        }
        raise('DUPLICATE_RECORD');
      }
      throw err;
    }

    const organizationId = user.organizationId;
    // Combine the "org created" welcome email and the verification email into
    // a single message: the welcome email carries the verify link when email
    // verification is required.
    const verificationUrl =
      settings.requireEmailVerification && token
        ? await this.emailService.buildVerificationLink(token)
        : undefined;

    if (organizationId) {
      await this.notifications.notifyAccountCreated(organizationId, {
        orgName: dto.orgName,
        email: dto.email,
        ...(verificationUrl ? { verificationUrl } : {}),
      });
    }

    if (settings.requireEmailVerification && token) {
      this.logger.log(`signup: user=${user.id} org created slug=${slug}`);
      return {
        message:
          'Account created. Please check your email to verify your address.',
      };
    } else {
      // Auto-verify if email verification is not required
      await this.userRepo.setEmailVerified(user.id);
      this.logger.log(
        `signup: user=${user.id} org created slug=${slug} (auto-verified)`,
      );
      return {
        message: 'Account created successfully. You can now log in.',
      };
    }
  }

  async login(dto: LoginDto) {
    // Check maintenance mode — platform admins can always log in
    const settings = await this.settingsCache.getSettings();
    if (settings.maintenanceMode && dto.userType !== 'PLATFORM') {
      raise('MAINTENANCE_MODE');
    }

    const user = await this.userRepo.findActiveByEmail(dto.email, dto.userType);
    if (!user) raise('INVALID_CREDENTIALS');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) raise('INVALID_CREDENTIALS');

    // Only check email verification if it's required by settings
    if (settings.requireEmailVerification && !user.emailVerified) {
      raise('EMAIL_NOT_VERIFIED');
    }

    if (!user.isActive) raise('ACCOUNT_DEACTIVATED');

    if (user.userType === 'ORGANIZATION' && user.organization) {
      if (user.organization.status === OrganizationStatus.INACTIVE)
        raise('ORG_INACTIVE');
    }

    // Second step (authenticator code). Throws the step the client must
    // show next; no session is issued until it passes.
    const { recoveryCodes } = await this.twoFactor.assertSecondFactor(
      user,
      dto.totpCode,
    );

    // Check if this is the user's first login (before updating lastLoginAt)
    const isFirstLogin = !user.lastLoginAt;

    await this.userRepo.touchLastLogin(user.id);

    const tokens = await this.tokenService.generateTokenPair(
      user.id,
      user.userType,
      user.organizationId ?? undefined,
      user.roleId ?? undefined,
    );

    return { ...tokens, isFirstLogin, recoveryCodes };
  }

  async logout(userId: string): Promise<void> {
    await this.tokenService.revokeUserTokens(userId);
  }

  async refresh(refreshToken: string) {
    let payload!: { sub: string; jti: string; userType: string };
    try {
      payload = this.tokenService.verifyRefreshToken(refreshToken);
    } catch {
      raise('INVALID_REFRESH_TOKEN');
    }

    const stored = await this.tokenService.findRefreshToken(
      payload.jti,
      payload.sub,
    );
    if (!stored || stored.revokedAt || stored.expiresAt < new Date())
      raise('INVALID_REFRESH_TOKEN');

    await this.tokenService.revokeToken(stored.id);

    return this.tokenService.generateTokenPair(
      stored.user.id,
      stored.user.userType,
      stored.user.organizationId ?? undefined,
      stored.user.roleId ?? undefined,
    );
  }

  async verifyEmail(token: string): Promise<{ message: string }> {
    return this.verificationService.verifyEmail(token);
  }

  async resendVerificationEmail(
    email: string,
  ): Promise<{ message: string; retryAfterSeconds?: number }> {
    const GENERIC_MESSAGE =
      'If your account is not verified, a new verification email has been sent.';

    const settings = await this.settingsCache.getSettings();
    if (!settings.requireEmailVerification) {
      return { message: GENERIC_MESSAGE };
    }

    const user = await this.userRepo.findByEmail(email);
    if (!user) return { message: GENERIC_MESSAGE };
    if (user.emailVerified) raise('EMAIL_ALREADY_VERIFIED');

    // WhatsApp-style escalating cooldown: every resend request lengthens the
    // wait (base doubling, capped) so an abuser spinning up accounts cannot
    // flood the mail/SMS pipeline. The streak decays once the max window has
    // passed without a request, so a genuine user can always recover. Throttled
    // requests still escalate the wait but never send an email.
    const now = Date.now();
    const lastAt = user.verificationResendLastAt?.getTime() ?? null;
    let count = user.verificationResendCount;

    if (
      lastAt !== null &&
      now - lastAt >= AUTH_CONSTANTS.RESEND_COOLDOWN_MAX_MS
    ) {
      await this.userRepo.resetVerificationResend(user.id);
      count = 0;
    }

    const waitMs = verificationResendCooldownMs(count);
    if (lastAt !== null && now - lastAt < waitMs) {
      await this.userRepo.bumpVerificationResend(user.id);
      const nextWaitMs = verificationResendCooldownMs(count + 1);
      this.logger.log(
        `resendVerification: user=${user.id} throttled (next wait ${nextWaitMs}ms)`,
      );
      return {
        message: GENERIC_MESSAGE,
        retryAfterSeconds: Math.ceil(nextWaitMs / 1000),
      };
    }

    // Allowed: never invalidate a still-valid token. Earlier resends deleted
    // every token, which broke the link in the original (or any previous)
    // email. Old links stay valid until they expire; we only clean up the ones
    // that already did.
    await this.userRepo.bumpVerificationResend(user.id);
    await this.verificationTokenRepo.deleteExpiredByUserId(user.id);

    const token = generateToken();
    const tokenHash = hashToken(token);
    await this.verificationTokenRepo.create({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(
        Date.now() + AUTH_CONSTANTS.VERIFICATION_TOKEN_TTL_MS,
      ),
    });

    await this.emailService.sendVerificationEmail(email, token);
    this.logger.log(
      `resendVerification: user=${user.id} resent verification email`,
    );

    return {
      message: GENERIC_MESSAGE,
      retryAfterSeconds: Math.ceil(
        verificationResendCooldownMs(count + 1) / 1000,
      ),
    };
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    return this.passwordService.forgotPassword(email);
  }

  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<{ message: string }> {
    return this.passwordService.resetPassword(token, newPassword);
  }

  async cleanupExpiredTokens() {
    return this.tokenService.cleanupExpiredTokens();
  }

  private async findAndValidateOrgInvite(tokenHash: string) {
    const invite = await this.orgInviteRepo.findByHash(tokenHash);
    if (!invite) raise('ORG_INVITE_NOT_FOUND');
    if (invite.acceptedAt) raise('ORG_INVITE_ALREADY_ACCEPTED');
    if (invite.expiresAt < new Date()) raise('ORG_INVITE_EXPIRED');
    return invite;
  }

  async getMe(userId: string) {
    const user = await this.userRepo.findActiveByIdWithProfile(userId);
    if (!user) raise('SESSION_INVALID');
    return {
      ...this.sanitizeUser(user),
      createdAt: user.createdAt,
    };
  }

  async updateProfile(
    userId: string,
    dto: {
      firstName?: string;
      lastName?: string;
      avatarUrl?: string;
      phone?: string;
    },
  ) {
    const user = await this.userRepo.findActiveById(userId);
    if (!user) raise('SESSION_INVALID');

    const updated = await this.userRepo.updateProfile(userId, dto);
    this.logger.log(`updateProfile: user=${userId} updated profile`);
    return {
      ...this.sanitizeUser(updated),
      createdAt: updated.createdAt,
    };
  }

  private sanitizeUser(user: Record<string, unknown>) {
    const safe = { ...user };
    delete safe.passwordHash;
    delete safe.refreshTokens;
    delete safe.verificationTokens;
    delete safe.passwordResetTokens;
    return safe;
  }
}
