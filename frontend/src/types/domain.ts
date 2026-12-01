// Domain entity types — these map to API response shapes from the backend

// ── Admin Users ──────────────────────────────────────────────────────────────

export interface AdminUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: string;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  organization?: { id: string; name: string } | null;
  role?: { id: string; name: string; scope: string } | null;
}

export interface AdminUsersListParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  search?: string;
  isActive?: boolean;
  userType?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateAdminUserData {
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  roleId?: string;
  organizationId?: string;
  emailVerified?: boolean;
}

export interface UpdateAdminUserData {
  firstName?: string;
  lastName?: string;
  email?: string;
  roleId?: string;
  organizationId?: string;
  isActive?: boolean;
  emailVerified?: boolean;
}

// ── Organization ─────────────────────────────────────────────────────────────

export interface Organization {
  id: string;
  name: string;
  type: string;
  status: string;
  email: string;
  website?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  municipality?: string | null;
  state?: string | null;
  country?: string | null;
  pinCode?: string | null;
  taxId?: string | null;
  logoUrl?: string | null;
  currency?: string | null;
  discoveryScope?: string | null;
  minOrderAmount?: number | string | null;
  contactUserId?: string | null;
  contactPerson?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  contactUser?: { id: string; firstName: string; lastName: string; email: string } | null;
  verification?: { status: string } | null;
  createdAt: string;
  _count?: { members: number };
  owner?: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  } | null;
  members?: Array<{
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    isActive: boolean;
    role?: { id: string; name: string } | null;
  }>;
}

export interface OrganizationsListParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  search?: string;
  type?: string;
  status?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateOrganizationData {
  name: string;
  type: string;
  email: string;
  website?: string;
  status?: string;
  phone?: string;
  address?: string;
  city?: string;
  municipality?: string;
  state?: string;
  country?: string;
  pinCode?: string;
  taxId?: string;
  logoUrl?: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactUserId?: string;
  currency?: string;
  discoveryScope?: string;
  minOrderAmount?: number | null;
}

export interface UpdateOrganizationData {
  name?: string;
  email?: string;
  type?: string;
  website?: string;
  phone?: string;
  address?: string;
  city?: string;
  municipality?: string;
  state?: string;
  country?: string;
  pinCode?: string;
  taxId?: string;
  logoUrl?: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  contactUserId?: string | null;
  currency?: string;
  discoveryScope?: string;
  minOrderAmount?: number | null;
  status?: string;
}

// ── Users ────────────────────────────────────────────────────────────────────

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  userType: string;
  isActive: boolean;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  role?: { id: string; name: string; scope: string } | null;
  organization?: { id: string; name: string } | null;
  isOwner?: boolean;
}

export interface UsersListParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  search?: string;
  isActive?: boolean;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateUserData {
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  roleId?: string;
}

export interface UpdateUserData {
  firstName?: string;
  lastName?: string;
  email?: string;
  roleId?: string;
}

// ── Invitations ───────────────────────────────────────────────────────────────

export interface Invitation {
  id: string;
  email: string;
  status: string;
  expiresAt: string;
  createdAt: string;
  role?: { id: string; name: string } | null;
  invitedBy?: {
    id: string;
    firstName: string;
    lastName: string;
  } | null;
}

export interface InvitationsListParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  order?: 'asc' | 'desc';
  search?: string;
  status?: string;
  dateField?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateInvitationData {
  email: string;
  roleId?: string;
}

// ── Organization invitations (invite an external org to join the platform) ──

export interface OrganizationInvite {
  id: string;
  email: string;
  organizationType: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreateOrganizationInviteData {
  email: string;
  organizationType: string;
}

// ── Shared ────────────────────────────────────────────────────────────────────

export interface ResetPasswordData {
  newPassword: string;
}

export interface UserColumnHandlers {
  onEdit: (user: AdminUser) => void;
  onToggle: (id: string, isActive: boolean) => void;
  onResetPassword: (id: string) => void;
  t: (key: string) => string;
  tCommon: (key: string) => string;
  tRoles: (key: string) => string;
}
