export type Availability = 'FULL' | 'PARTIAL' | 'UNAVAILABLE';

export function deriveAvailability(
  availableQuantity: number | null | undefined,
  rfqItemQuantity: number,
): Availability {
  if (availableQuantity == null) return 'FULL';
  if (availableQuantity <= 0) return 'UNAVAILABLE';
  if (availableQuantity >= rfqItemQuantity) return 'FULL';
  return 'PARTIAL';
}
