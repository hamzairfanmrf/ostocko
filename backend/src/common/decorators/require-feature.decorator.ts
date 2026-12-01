import { SetMetadata } from '@nestjs/common';

export const REQUIRE_FEATURE_KEY = 'requireFeature';

/**
 * Marks a route handler as requiring a specific billing feature entitlement.
 * Used with the EntitlementGuard to gate API endpoints based on the
 * organization's subscription plan.
 *
 * @example
 * ```typescript
 * @Post()
 * @RequireFeature('rfq')
 * async createRfq(@Body() dto: CreateRfqDto) {
 *   // Only accessible if org has 'rfq' feature and is not over limit
 * }
 * ```
 */
export const RequireFeature = (featureKey: string) =>
  SetMetadata(REQUIRE_FEATURE_KEY, featureKey);
