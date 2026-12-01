import { Injectable, CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { raise } from '@/common/errors/app-errors';
import { REQUIRE_FEATURE_KEY } from '@/common/decorators/require-feature.decorator';
import { BillingEntitlementsService } from '@/modules/billing/billing-entitlements.service';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

/**
 * Guard that enforces feature entitlements based on the @RequireFeature decorator.
 * Checks if the organization's subscription plan allows access to the feature,
 * and whether usage limits have been reached.
 *
 * When a feature is not allowed, throws a structured ForbiddenException with
 * entitlement details so the frontend can display the appropriate upgrade prompt.
 *
 * Usage:
 * 1. Apply globally: `APP_GUARD` provider in app.module.ts
 * 2. Mark routes: `@RequireFeature('rfq')` on controller methods
 *
 * The guard only runs when @RequireFeature is present. Routes without the
 * decorator are unaffected.
 */
@Injectable()
export class EntitlementGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlements: BillingEntitlementsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // 1. Check if route has @RequireFeature decorator
    const featureKey = this.reflector.getAllAndOverride<string>(
      REQUIRE_FEATURE_KEY,
      [context.getHandler(), context.getClass()],
    );

    // No feature requirement = allow
    if (!featureKey) {
      return true;
    }

    // 2. Extract authenticated user from request
    const request = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;

    // No user = auth guard should have caught this already
    if (!user?.organizationId) {
      raise('FEATURE_NOT_ALLOWED', {
        message: 'Organization context required',
        details: {
          feature: featureKey,
          reason: 'no_organization',
        },
      });
    }

    // 3. Check entitlement
    const check = await this.entitlements.checkFeature(
      user.organizationId,
      featureKey,
    );

    // 4. Allow or deny with rich error context
    if (!check.allowed) {
      raise('FEATURE_NOT_ALLOWED', {
        message: check.message,
        details: {
          feature: featureKey,
          enabled: check.enabled,
          limitType: check.limitType,
          limit: check.limit,
          usage: check.usage,
          limitReached: check.limitReached,
          reason: check.reason,
        },
      });
    }

    return true;
  }
}
