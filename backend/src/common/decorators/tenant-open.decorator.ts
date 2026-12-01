import { SetMetadata } from '@nestjs/common';

export const IS_TENANT_OPEN_KEY = 'isTenantOpen';

/**
 * Marks a route as tenant-open: JwtAccessGuard still runs (the request.user
 * is populated and the JWT must be valid) but TenantGuard skips the
 * organization-status / verification-suspension checks. Used for session
 * endpoints a suspended organization must still reach (e.g. GET /auth/me,
 * POST /auth/logout) so the frontend can render a dedicated suspended screen
 * instead of being hard-blocked.
 */
export const TenantOpen = () => SetMetadata(IS_TENANT_OPEN_KEY, true);
