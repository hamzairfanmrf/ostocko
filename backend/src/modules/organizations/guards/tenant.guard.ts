import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import { Reflector } from '@nestjs/core';
import { OrganizationStatus } from '@db';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';
import { IS_TENANT_OPEN_KEY } from '@/common/decorators/tenant-open.decorator';
import type { AuthenticatedUser } from '@/common/types/authenticated-user.type';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const request = ctx
      .switchToHttp()
      .getRequest<{ user: AuthenticatedUser }>();
    const user = request.user;

    if (!user) raise('SESSION_INVALID');

    // Tenant-open routes (e.g. /auth/me, /auth/logout) remain reachable for
    // suspended/inactive organizations so the app can surface the suspended
    // screen and allow sign-out. JwtAccessGuard still authenticates first.
    const isTenantOpen = this.reflector.getAllAndOverride<boolean>(
      IS_TENANT_OPEN_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (isTenantOpen) return true;

    if (user.userType === 'PLATFORM') return true;

    if (!user.organization) raise('ORG_NO_ASSOCIATION');

    if (user.organization.status === OrganizationStatus.SUSPENDED)
      raise('ORG_SUSPENDED');

    if (user.organization.status === OrganizationStatus.INACTIVE)
      raise('ORG_INACTIVE');

    // Organization-level verification: SUSPENDED denies ALL application access
    // (not just marketplace). The verification status is carried on the JWT
    // (loaded by JwtAccessGuard), consistent with how org status is enforced —
    // a re-login is required after the state changes.
    const verificationStatus = user.organization.verification?.status;
    if (verificationStatus === 'SUSPENDED') raise('ORG_SUSPENDED');

    return true;
  }
}
