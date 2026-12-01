export const PLATFORM_SETUP_STEPS = [
  'verification',
  'profile',
  'documents',
  'subscription',
] as const;

export type PlatformSetupStep = (typeof PLATFORM_SETUP_STEPS)[number];

export const PLATFORM_SETUP_TOTAL = PLATFORM_SETUP_STEPS.length;

export function getSetupStepNumber(step: PlatformSetupStep): number {
  return PLATFORM_SETUP_STEPS.indexOf(step) + 1;
}
