import { BadRequestException } from '@nestjs/common';
import { QuotationStatus } from '@db';
import { assertTransition } from './quotation-status.machine';

describe('assertTransition', () => {
  it('allows DRAFT -> SUBMITTED / CANCELLED', () => {
    for (const to of [QuotationStatus.SUBMITTED, QuotationStatus.CANCELLED]) {
      expect(() => assertTransition(QuotationStatus.DRAFT, to)).not.toThrow();
    }
  });

  it('allows SUBMITTED -> IN_REVIEW / CANCELLED', () => {
    for (const to of [QuotationStatus.IN_REVIEW, QuotationStatus.CANCELLED]) {
      expect(() =>
        assertTransition(QuotationStatus.SUBMITTED, to),
      ).not.toThrow();
    }
  });

  it('allows IN_REVIEW -> APPROVED / REJECTED / CANCELLED', () => {
    for (const to of [
      QuotationStatus.APPROVED,
      QuotationStatus.REJECTED,
      QuotationStatus.CANCELLED,
    ]) {
      expect(() =>
        assertTransition(QuotationStatus.IN_REVIEW, to),
      ).not.toThrow();
    }
  });

  it('rejects any transition out of APPROVED', () => {
    expect(() =>
      assertTransition(QuotationStatus.APPROVED, QuotationStatus.DRAFT),
    ).toThrow(BadRequestException);
  });

  it('rejects any transition out of REJECTED', () => {
    expect(() =>
      assertTransition(QuotationStatus.REJECTED, QuotationStatus.DRAFT),
    ).toThrow(BadRequestException);
  });

  it('rejects skipping straight from DRAFT to APPROVED', () => {
    expect(() =>
      assertTransition(QuotationStatus.DRAFT, QuotationStatus.APPROVED),
    ).toThrow(BadRequestException);
  });

  it('rejects any transition out of a terminal CANCELLED state', () => {
    expect(() =>
      assertTransition(QuotationStatus.CANCELLED, QuotationStatus.SUBMITTED),
    ).toThrow(BadRequestException);
  });

  it('rejects any transition out of REJECTED (terminal)', () => {
    expect(() =>
      assertTransition(QuotationStatus.REJECTED, QuotationStatus.SUBMITTED),
    ).toThrow(BadRequestException);
  });
});
