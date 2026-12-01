import { AwardOutcomeStatus } from '@db';

/** Returns true when an outcome status represents a terminal (no further updates) state. */
export function isTerminal(s: AwardOutcomeStatus): boolean {
  return s === AwardOutcomeStatus.DELIVERED || s === AwardOutcomeStatus.CLOSED;
}
