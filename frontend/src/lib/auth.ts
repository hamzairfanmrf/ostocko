'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api';

export type UserType = 'PLATFORM' | 'ORGANIZATION';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: UserType;
  isActive: boolean;
  createdAt?: string | Date;
  lastLoginAt?: string | Date | null;
  avatarUrl?: string | null;
  phone?: string | null;
  organization?: {
    id: string;
    name: string;
    slug: string;
    type: string;
    status: string;
    logoUrl?: string | null;
    verification?: { status: string } | null;
  } | null;
  role?: {
    id: string;
    name: string;
    scope: string;
    rolePermissions?: Array<{
      permission: { key: string; description: string };
    }>;
  } | null;
  permissions: string[];
  name: string;
}

export interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string, userType?: 'PLATFORM' | 'ORGANIZATION', totpCode?: string) => Promise<{ userType: string; isFirstLogin: boolean; suspended: boolean; recoveryCodes?: string[] } | undefined>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  can: (permission: string) => boolean;
}

export function isOrganizationSuspended(user: AuthUser | null): boolean {
  return (
    user?.userType === 'ORGANIZATION' &&
    (user.organization?.status === 'SUSPENDED' ||
      user.organization?.verification?.status === 'SUSPENDED')
  );
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

interface RawUserData {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  userType: 'PLATFORM' | 'ORGANIZATION';
  isActive: boolean;
  createdAt?: string | Date;
  lastLoginAt?: string | Date | null;
  avatarUrl?: string | null;
  phone?: string | null;
  organization?: { id: string; name: string; slug: string; type: string; status: string; logoUrl?: string | null; verification?: { status: string } | null } | null;
  role?: { id: string; name: string; scope: string; rolePermissions?: Array<{ permission: { key: string; description: string } }> } | null;
}

async function fetchMe(): Promise<AuthUser | null> {
  try {
    const result = await api.get<RawUserData>('/api/auth/me');
    const data = result.data;
    const permissions = data.role?.rolePermissions
      ? data.role.rolePermissions.map((rp) => rp.permission.key)
      : [];
    return {
      id: data.id,
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      userType: data.userType,
      isActive: data.isActive,
      createdAt: data.createdAt,
      lastLoginAt: data.lastLoginAt,
      avatarUrl: data.avatarUrl ?? null,
      phone: data.phone ?? null,
      organization: data.organization,
      role: data.role,
      permissions,
      name: `${data.firstName} ${data.lastName}`,
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function init() {
      const data = await fetchMe();
      if (mounted) {
        setUser(data);
        setIsLoading(false);
      }
    }

    init();

    const handleUnauthorized = () => {
      if (mounted) setUser(null);
    };
    
    if (typeof window !== 'undefined') {
      window.addEventListener('auth:unauthorized', handleUnauthorized);
    }

    return () => { 
      mounted = false; 
      if (typeof window !== 'undefined') {
        window.removeEventListener('auth:unauthorized', handleUnauthorized);
      }
    };
  }, []);

  const login = useCallback(async (email: string, password: string, userType?: 'PLATFORM' | 'ORGANIZATION', totpCode?: string) => {
    const payload: { email: string; password: string; userType?: 'PLATFORM' | 'ORGANIZATION'; totpCode?: string } = { email, password };
    if (userType) {
      payload.userType = userType;
    }
    if (totpCode) {
      payload.totpCode = totpCode;
    }
    const result = await api.post<{ user?: { userType: string }; isFirstLogin?: boolean; recoveryCodes?: string[] }>('/api/auth/login', payload);
    const data = result.data;
    const userData = await fetchMe();
    if (userData) {
      userData.userType = (data.user?.userType as UserType) ?? userData.userType;
      setUser(userData);

      return {
        userType: data.user?.userType ?? userData.userType,
        isFirstLogin: data.isFirstLogin ?? false,
        suspended: isOrganizationSuspended(userData),
        recoveryCodes: data.recoveryCodes,
      };
    }
    return undefined;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/api/auth/logout', {});
    } catch {
      // logout failure is non-fatal
    }
    setUser(null);
  }, []);

  const refresh = useCallback(async () => {
    const data = await fetchMe();
    setUser(data);
  }, []);

  const can = useCallback((permission: string): boolean => {
    if (!user) return false;
    return user.permissions.includes(permission);
  }, [user]);

  const value: AuthContextValue = {
    user,
    isLoading,
    isAuthenticated: !!user,
    login,
    logout,
    refresh,
    can,
  };

  return React.createElement(AuthContext.Provider, { value }, children);
}
