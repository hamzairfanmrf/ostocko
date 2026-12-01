import { z } from 'zod';

export const PRODUCT_NAME_MIN_LENGTH = 2;
export const PRODUCT_NAME_MAX_LENGTH = 500;

export const PRODUCT_NAME_MESSAGES = {
  TOO_SHORT: 'Product name must be at least 2 characters',
  NEEDS_LETTERS: 'Product name must contain at least 2 letters',
  EDGE_PUNCTUATION: 'Product name cannot start or end with punctuation',
  PUNCTUATION_RUN: 'Product name contains too many repeated punctuation marks',
  REPEATED: 'Product name cannot be a repetitive or gibberish value',
  TOO_MUCH_PUNCTUATION: 'Product name contains too much punctuation',
} as const;

const LETTER_RE = /\p{L}/gu;
const ALNUM_RE = /[\p{L}\p{N}]/gu;
const LEAD_OR_TRAIL_JUNK = /^[.,;:!?_]+|[.,;:!?_]+$/u;
const PUNCT_RUN = /(\p{P})\1{2,}/u;

function getProductNameIssues(value: string): string[] {
  const issues: string[] = [];
  const v = value.trim();
  if (v.length === 0) return issues;

  const letterCount = (v.match(LETTER_RE) ?? []).length;
  if (letterCount < 2) issues.push(PRODUCT_NAME_MESSAGES.NEEDS_LETTERS);

  if (LEAD_OR_TRAIL_JUNK.test(v)) issues.push(PRODUCT_NAME_MESSAGES.EDGE_PUNCTUATION);
  if (PUNCT_RUN.test(v)) issues.push(PRODUCT_NAME_MESSAGES.PUNCTUATION_RUN);

  const core = v.replace(/[\s\p{P}]+/gu, '').toLowerCase();
  if (core.length > 0 && new Set([...core]).size < 2) {
    issues.push(PRODUCT_NAME_MESSAGES.REPEATED);
  }

  const nonWhitespace = v.replace(/\s/gu, '');
  const alnumCount = (nonWhitespace.match(ALNUM_RE) ?? []).length;
  if (nonWhitespace.length > 0 && alnumCount / nonWhitespace.length < 0.5) {
    issues.push(PRODUCT_NAME_MESSAGES.TOO_MUCH_PUNCTUATION);
  }

  return issues;
}

export function productNameSchema(maxLength = PRODUCT_NAME_MAX_LENGTH) {
  return z
    .string()
    .trim()
    .min(PRODUCT_NAME_MIN_LENGTH, PRODUCT_NAME_MESSAGES.TOO_SHORT)
    .max(maxLength, `Product name must be at most ${maxLength} characters`)
    .superRefine((value, ctx) => {
      for (const message of getProductNameIssues(value)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message });
      }
    });
}