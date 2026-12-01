export const AUTH_CONSTANTS = {
  // Token durations (milliseconds)
  ACCESS_TOKEN_TTL_MS: 15 * 60 * 1000,
  REFRESH_TOKEN_TTL_MS: 7 * 24 * 60 * 60 * 1000,
  VERIFICATION_TOKEN_TTL_MS: 24 * 60 * 60 * 1000,
  PASSWORD_RESET_TOKEN_TTL_MS: 60 * 60 * 1000,
  INVITE_TOKEN_TTL_MS: 48 * 60 * 60 * 1000,
  CLEANUP_INTERVAL_MS: 24 * 60 * 60 * 1000,

  // Verification resend anti-abuse (WhatsApp-style): the wait doubles with
  // every resend request, capped at MAX. A streak decays once MAX has passed
  // without a request, so a real user who lost the email can always recover.
  RESEND_COOLDOWN_BASE_MS: 60 * 1000,
  RESEND_COOLDOWN_MAX_MS: 6 * 60 * 60 * 1000,

  // JWT expiry strings consumed by @nestjs/jwt
  ACCESS_TOKEN_EXPIRY: '15m',
  REFRESH_TOKEN_EXPIRY: '7d',

  // Cookie paths
  REFRESH_COOKIE_PATH: '/api/auth',

  // Crypto
  BCRYPT_ROUNDS: 12,
  TOKEN_BYTES: 32,
} as const;

/**
 * Verification-resend cooldown for a user who has made `count` resend
 * requests (WhatsApp-style escalation): 1 request → base wait, then it
 * doubles per request until the cap. `count <= 0` means a fresh streak
 * (no wait — the very first request is always allowed).
 */
export function verificationResendCooldownMs(count: number): number {
  if (count <= 0) return 0;
  return Math.min(
    AUTH_CONSTANTS.RESEND_COOLDOWN_BASE_MS * Math.pow(2, count - 1),
    AUTH_CONSTANTS.RESEND_COOLDOWN_MAX_MS,
  );
}
