import { SetMetadata } from '@nestjs/common';

export const MARKETPLACE_ACCESS_KEY = 'marketplaceAccess';

/**
 * Marks a route (or controller) as part of the marketplace surface. The
 * global MarketplaceVerificationGuard enforces organization verification on
 * these routes only — non-marketplace routes (profile, billing, verification
 * workflow) are never gated here.
 */
export const MarketplaceAccess = () =>
  SetMetadata(MARKETPLACE_ACCESS_KEY, true);
