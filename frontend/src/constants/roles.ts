export const ROLES = {
  PLATFORM_OWNER: 'platform_owner',
  PLATFORM_ADMIN: 'platform_admin',
  ORG_OWNER: 'organization_owner',
  ORG_ADMIN: 'organization_admin',
  ORG_MEMBER: 'organization_member',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

export const ORG_TYPES = {
  PHARMACY: 'PHARMACY',
  SUPPLIER: 'SUPPLIER',
  DISTRIBUTOR: 'DISTRIBUTOR',
  BUYER: 'BUYER',
} as const;

export type OrgType = (typeof ORG_TYPES)[keyof typeof ORG_TYPES];

export const USER_TYPES = {
  PLATFORM: 'PLATFORM',
  ORGANIZATION: 'ORGANIZATION',
} as const;

export type UserType = (typeof USER_TYPES)[keyof typeof USER_TYPES];

export const SCOPES = {
  PLATFORM: 'PLATFORM',
  ORGANIZATION: 'ORGANIZATION',
} as const;

export type Scope = (typeof SCOPES)[keyof typeof SCOPES];

// Human-readable labels for roles
export const ROLE_LABELS: Record<string, string> = {
  platform_owner: 'Platform Owner',
  platform_admin: 'Platform Admin',
  organization_owner: 'Organization Owner',
  organization_admin: 'Organization Admin',
  organization_member: 'Organization Member',
};

// Human-readable labels for organization types
export const ORG_TYPE_LABELS: Record<string, string> = {
  PHARMACY: 'Pharmacy',
  SUPPLIER: 'Supplier',
  DISTRIBUTOR: 'Distributor',
  BUYER: 'Buyer',
};

// Human-readable labels for user account types
export const USER_TYPE_LABELS: Record<string, string> = {
  PLATFORM: 'Platform User',
  ORGANIZATION: 'Organization Account',
};

// Human-readable labels for scopes
export const SCOPE_LABELS: Record<string, string> = {
  PLATFORM: 'Platform Level',
  ORGANIZATION: 'Organization Level',
};

// Helper function to get display label for any enum value
export const getDisplayLabel = (
  value: string,
  labelMap: Record<string, string>,
  fallback?: string
): string => {
  return labelMap[value] || fallback || value;
};

// Specific helper functions for each enum type
export const getRoleLabel = (role: string): string => {
  return getDisplayLabel(role, ROLE_LABELS, 'Unknown Role');
};

export const getOrgTypeLabel = (orgType: string): string => {
  return getDisplayLabel(orgType, ORG_TYPE_LABELS, 'Unknown Type');
};

export const getUserTypeLabel = (userType: string): string => {
  return getDisplayLabel(userType, USER_TYPE_LABELS, 'Unknown User Type');
};

export const getScopeLabel = (scope: string): string => {
  return getDisplayLabel(scope, SCOPE_LABELS, 'Unknown Scope');
};
