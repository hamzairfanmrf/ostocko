import { randomBytes, createHash } from 'node:crypto';
import { AUTH_CONSTANTS } from '@/common/constants/auth.constants';

/** Returns a cryptographically-random hex string suitable as a raw token. */
export function generateToken(): string {
  return randomBytes(AUTH_CONSTANTS.TOKEN_BYTES).toString('hex');
}

/** SHA-256 hash of `token` — suitable for safe database storage. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Returns a short random hex string suitable as a URL-safe slug suffix. */
export function generateSlugSuffix(): string {
  return randomBytes(3).toString('hex');
}
