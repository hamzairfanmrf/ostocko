import { BadRequestException } from '@nestjs/common';
import { RfqStatus } from '@db';
import { assertTransition } from './rfq-status.machine';

describe('assertTransition', () => {
  it('allows DRAFT -> SENT and DRAFT -> CANCELLED', () => {
    expect(() =>
      assertTransition(RfqStatus.DRAFT, RfqStatus.SENT),
    ).not.toThrow();
    expect(() =>
      assertTransition(RfqStatus.DRAFT, RfqStatus.CANCELLED),
    ).not.toThrow();
  });

  it('allows SENT -> IN_REVIEW / CLOSED / CANCELLED', () => {
    for (const to of [
      RfqStatus.IN_REVIEW,
      RfqStatus.CLOSED,
      RfqStatus.CANCELLED,
    ]) {
      expect(() => assertTransition(RfqStatus.SENT, to)).not.toThrow();
    }
  });

  it('rejects skipping straight from DRAFT to CLOSED', () => {
    expect(() => assertTransition(RfqStatus.DRAFT, RfqStatus.CLOSED)).toThrow(
      BadRequestException,
    );
  });

  it('rejects any transition out of a terminal CLOSED state', () => {
    expect(() => assertTransition(RfqStatus.CLOSED, RfqStatus.SENT)).toThrow(
      BadRequestException,
    );
  });

  it('rejects reviving a CANCELLED RFQ', () => {
    expect(() => assertTransition(RfqStatus.CANCELLED, RfqStatus.SENT)).toThrow(
      BadRequestException,
    );
  });
});
