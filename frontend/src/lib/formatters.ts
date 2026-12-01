/**
 * Utility functions for formatting backend enum values into user-friendly display text
 */

import {
  ROLE_LABELS,
  ORG_TYPE_LABELS,
  USER_TYPE_LABELS,
  SCOPE_LABELS,
} from '@/constants/roles';

/**
 * Format role enum to display text
 * @example formatRole('platform_owner') => 'Platform Owner'
 */
export const formatRole = (role: string | null | undefined): string => {
  if (!role) return 'N/A';
  return ROLE_LABELS[role] || role;
};

/**
 * Format organization type enum to display text
 * @example formatOrgType('PHARMACY') => 'Pharmacy'
 */
export const formatOrgType = (orgType: string | null | undefined): string => {
  if (!orgType) return 'N/A';
  return ORG_TYPE_LABELS[orgType] || orgType;
};

/**
 * Format user type enum to display text
 * @example formatUserType('PLATFORM') => 'Platform User'
 */
export const formatUserType = (userType: string | null | undefined): string => {
  if (!userType) return 'N/A';
  return USER_TYPE_LABELS[userType] || userType;
};

/**
 * Format scope enum to display text
 * @example formatScope('ORGANIZATION') => 'Organization Level'
 */
export const formatScope = (scope: string | null | undefined): string => {
  if (!scope) return 'N/A';
  return SCOPE_LABELS[scope] || scope;
};

/**
 * Format snake_case to Title Case
 * @example formatSnakeCase('platform_user') => 'Platform User'
 */
export const formatSnakeCase = (value: string | null | undefined): string => {
  if (!value) return 'N/A';
  return value
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
};

/**
 * Format SCREAMING_SNAKE_CASE to Title Case
 * @example formatScreamingSnakeCase('ORGANIZATION_ADMIN') => 'Organization Admin'
 */
export const formatScreamingSnakeCase = (
  value: string | null | undefined
): string => {
  if (!value) return 'N/A';
  return value
    .split('_')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ');
};

/**
 * Convert SCREAMING_SNAKE_CASE to PascalCase for message-key suffixes.
 * @example toPascalSuffix('TRIAL_STARTED') => 'TrialStarted' (key: 'eventTrialStarted')
 */
export const toPascalSuffix = (value: string): string =>
  value
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');

/**
 * Generic enum formatter with fallback
 * @example formatEnum('platform_owner', ROLE_LABELS) => 'Platform Owner'
 */
export const formatEnum = (
  value: string | null | undefined,
  labelMap: Record<string, string>,
  fallback: string = 'N/A'
): string => {
  if (!value) return fallback;
  return labelMap[value] || formatSnakeCase(value);
};
