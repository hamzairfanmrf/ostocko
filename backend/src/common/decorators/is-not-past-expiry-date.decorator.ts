import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

/**
 * Today (UTC, date-only) as `yyyy-MM-dd`. Expiry dates are compared at day
 * granularity so a quote arriving near a timezone boundary behaves the same
 * as one arriving the next morning.
 */
export function todayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Guards against expiry dates already in the past (e.g. "2010-01-01") on
 * quotations, supplier products and catalog products. Empty values are left
 * to `@IsOptional`. The same rule is enforced client-side in the frontend
 * shared helper (src/lib/expiry.ts) and by disabling past days in DatePicker.
 */
export function isNotPastExpiryDate(value: unknown): boolean {
  if (typeof value !== 'string' || value.length === 0) return true;
  const datePart = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return true;
  return datePart >= todayDateString();
}

export const EXPIRY_DATE_ERROR_MESSAGE = 'Expiry date cannot be in the past';

@ValidatorConstraint({ name: 'isNotPastExpiryDate', async: false })
export class IsNotPastExpiryDateConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isNotPastExpiryDate(value);
  }

  defaultMessage(): string {
    return EXPIRY_DATE_ERROR_MESSAGE;
  }
}

/**
 * Validates that an expiry date (if provided) is not already in the past.
 *
 * @example
 *   @IsOptional()
 *   @IsDateString()
 *   @IsNotPastExpiryDate()
 *   expiryDate?: string;
 */
export function IsNotPastExpiryDate(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return function (object: object, propertyName: string | symbol) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName as string,
      options: validationOptions,
      constraints: [],
      validator: IsNotPastExpiryDateConstraint,
    });
  };
}
