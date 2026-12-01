import { RfqStatus } from '@db';
import { raise } from '@/common/errors/app-errors';

const TRANSITIONS: Record<RfqStatus, RfqStatus[]> = {
  [RfqStatus.DRAFT]: [RfqStatus.SENT, RfqStatus.CANCELLED],
  [RfqStatus.SENT]: [
    RfqStatus.IN_REVIEW,
    RfqStatus.CLOSED,
    RfqStatus.CANCELLED,
  ],
  [RfqStatus.IN_REVIEW]: [RfqStatus.CLOSED, RfqStatus.CANCELLED],
  [RfqStatus.CLOSED]: [RfqStatus.IN_REVIEW],
  [RfqStatus.CANCELLED]: [],
};

/** Throws `RFQ_INVALID_TRANSITION` if `from -> to` is not allowed. */
export function assertTransition(from: RfqStatus, to: RfqStatus): void {
  if (!TRANSITIONS[from].includes(to)) raise('RFQ_INVALID_TRANSITION');
}
