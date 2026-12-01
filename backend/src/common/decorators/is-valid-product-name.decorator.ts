import {
  registerDecorator,
  ValidationOptions,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

const LETTER_RE = /\p{L}/gu;
const ALNUM_RE = /[\p{L}\p{N}]/gu;
const LEAD_OR_TRAIL_JUNK = /^[.,;:!?_]+|[.,;:!?_]+$/u;
const PUNCT_RUN = /(\p{P})\1{2,}/u;

/**
 * Guards against garbage product names such as "......sdddad....", "aaaaaaa"
 * or punctuation-heavy strings while still accepting real pharma names like
 * "Paracetamol 500mg" or "Sérum physiologique 0,9%". The same rule set is
 * enforced client-side in the frontend shared validator (src/lib/product-name.ts).
 */
export function isValidProductName(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const v = value.trim();
  if (v.length < 2) return false;

  const letterCount = (v.match(LETTER_RE) ?? []).length;
  if (letterCount < 2) return false;

  if (LEAD_OR_TRAIL_JUNK.test(v)) return false;
  if (PUNCT_RUN.test(v)) return false;

  const core = v.replace(/[\s\p{P}]+/gu, '').toLowerCase();
  if (core.length > 0 && new Set([...core]).size < 2) return false;

  const nonWhitespace = v.replace(/\s/gu, '');
  const alnumCount = (nonWhitespace.match(ALNUM_RE) ?? []).length;
  if (nonWhitespace.length > 0 && alnumCount / nonWhitespace.length < 0.5)
    return false;

  return true;
}

export const PRODUCT_NAME_ERROR_MESSAGE =
  'Product name is not valid — use a real product name such as "Paracetamol 500mg"';

@ValidatorConstraint({ name: 'isValidProductName', async: false })
export class IsValidProductNameConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return isValidProductName(value);
  }

  defaultMessage(): string {
    return PRODUCT_NAME_ERROR_MESSAGE;
  }
}

/**
 * Validates that a DTO field is a real product name and not garbage input.
 *
 * @example
 *   @IsValidProductName()
 *   productName: string;
 */
export function IsValidProductName(
  validationOptions?: ValidationOptions,
): PropertyDecorator {
  return function (object: object, propertyName: string | symbol) {
    registerDecorator({
      target: object.constructor,
      propertyName: propertyName as string,
      options: validationOptions,
      constraints: [],
      validator: IsValidProductNameConstraint,
    });
  };
}
