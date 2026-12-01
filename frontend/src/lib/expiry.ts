/**
 * Expiry-date guard shared across quote, supplier-product and catalog forms.
 * Expiry dates are compared at day granularity (UTC) — a date strictly before
 * today is "in the past" and cannot be quoted or added. The same rule is
 * enforced in the backend DTOs via @IsNotPastExpiryDate.
 */
export const EXPIRY_DATE_ERROR_MESSAGE = 'Expiry date cannot be in the past';

export function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isPastExpiryDate(value: string | null | undefined): boolean {
  if (!value) return false;
  return value.slice(0, 10) < todayDateString();
}

export function expiryDateError(value?: string | null): string | null {
  return isPastExpiryDate(value) ? EXPIRY_DATE_ERROR_MESSAGE : null;
}