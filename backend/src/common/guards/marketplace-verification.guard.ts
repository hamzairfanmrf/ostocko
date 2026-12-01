import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';
import { MARKETPLACE_ACCESS_KEY } from '@/common/decorators/marketplace-access.decorator';
import { OrganizationVerificationAccessService } from '@/common/services/organization-verification-access.service';
import { isProfileComplete } from '@/common/helpers/profile-completion.helper';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

/**
 * Global guard that enforces profile completion + verification on marketplace
 * routes.
 *
 * Only activates when a route is decorated with {@link MarketplaceAccess}.
 * Platform users and routes without the decorator are unaffected.
 *
 * Enforced in order:
 * 1. Profile completion (basic info + geo + currency)
 * 2. Verification status (grace period, verified, etc.)
 *
 * SUSPENDED orgs are denied full access earlier by the TenantGuard.
 *
 * Usage:
 *   @Controller('rfqs')
 *   @MarketplaceAccess()
 *   export class RfqController { ... }
 */
@Injectable()
export class MarketplaceVerificationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verificationAccess: OrganizationVerificationAccessService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const isMarketplace = this.reflector.getAllAndOverride<boolean>(
      MARKETPLACE_ACCESS_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (!isMarketplace) return true;

    const request = ctx
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;

    // Platform users and users without an org context are not marketplace
    // tenants — the JwtAccessGuard + TenantGuard already enforced identity.
    if (!user || user.userType === 'PLATFORM' || !user.organization) {
      return true;
    }

    // ── Gate 1: profile completion ──────────────────────────────────────
    const org = user.organization;
    if (!isProfileComplete(org)) {
      throw new ForbiddenException({
        code: 'ORGANIZATION_PROFILE_INCOMPLETE',
        message:
          'Your organization profile must be completed before accessing marketplace features.',
        details: {
          profileComplete: false,
          missingProfileFields: [
            ...((!org.phone && ['phone']) || []),
            ...((!org.address && ['address']) || []),
            ...((!org.city && ['city']) || []),
            ...((!org.state && ['state']) || []),
            ...((!org.pinCode && ['pinCode']) || []),
            ...((!org.country && ['country']) || []),
            ...((!org.currency && ['currency']) || []),
            ...((org.type === 'SUPPLIER' &&
              !org.discoveryScope && ['discoveryScope']) ||
              []),
          ],
        },
      });
    }

    // ── Gate 2: verification ────────────────────────────────────────────
    const state = await this.verificationAccess.evaluate({
      verification: org.verification ?? undefined,
    });

    if (state.marketplaceAllowed) return true;

    if (state.reason === 'suspended') {
      throw new ForbiddenException({
        code: 'ORGANIZATION_SUSPENDED',
        message: 'Your organization has been suspended',
        details: {
          status: state.status,
          required: state.required,
          deadline: state.verificationDeadline?.toISOString() ?? null,
          marketplaceAllowed: false,
          reason: state.reason,
        },
      });
    }

    throw new ForbiddenException({
      code: 'ORGANIZATION_VERIFICATION_REQUIRED',
      message:
        'Your organization must complete verification to access marketplace features.',
      details: {
        status: state.status,
        required: state.required,
        deadline: state.verificationDeadline?.toISOString() ?? null,
        marketplaceAllowed: false,
        reason: state.reason,
      },
    });
  }
}
