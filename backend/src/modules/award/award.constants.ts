import { RfqStatus } from '@db';

export const ENTITY_AWARD = 'AwardAllocation';

// RFQ statuses a pharmacy may award against.
export const RFQ_AWARDABLE_STATUSES: RfqStatus[] = [
  RfqStatus.SENT,
  RfqStatus.IN_REVIEW,
];

export const AWARD_ALLOWED_SORT = new Set([
  'createdAt',
  'updatedAt',
  'awardedAt',
]);
