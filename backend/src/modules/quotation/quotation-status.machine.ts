import { QuotationStatus } from '@db';
import { raise } from '@/common/errors/app-errors';

const TRANSITIONS: Record<QuotationStatus, QuotationStatus[]> = {
  [QuotationStatus.DRAFT]: [
    QuotationStatus.SUBMITTED,
    QuotationStatus.CANCELLED,
  ],
  [QuotationStatus.SUBMITTED]: [
    QuotationStatus.IN_REVIEW,
    QuotationStatus.CANCELLED,
  ],
  [QuotationStatus.IN_REVIEW]: [
    QuotationStatus.APPROVED,
    QuotationStatus.REJECTED,
    QuotationStatus.CANCELLED,
  ],
  [QuotationStatus.APPROVED]: [],
  [QuotationStatus.REJECTED]: [],
  [QuotationStatus.CANCELLED]: [],
};

/** Throws `QUOTATION_INVALID_TRANSITION` if `from -> to` is not allowed. */
export function assertTransition(
  from: QuotationStatus,
  to: QuotationStatus,
): void {
  if (!TRANSITIONS[from].includes(to)) raise('QUOTATION_INVALID_TRANSITION');
}
