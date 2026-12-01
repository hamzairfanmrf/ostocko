/* eslint-disable @typescript-eslint/no-unused-vars, @typescript-eslint/no-explicit-any */
import '@tanstack/react-table';
import type { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

declare module '@tanstack/react-table' {
  interface TableMeta<TData extends unknown> {
    t?: (key: string, values?: Record<string, string | number | Date>) => string;
    tCommon?: (key: string) => string;
    tRoles?: (key: string) => string;
    tc?: (key: string, values?: Record<string, string | number | Date>) => string;
    typeLabel?: (type: string) => string;
    isPharmacy?: boolean;
    router?: AppRouterInstance;
    rfqItemMap?: Map<string, any>;
    acceptMap?: Map<string, any>;
    openEdit?: (data: any) => void;
    onEdit?: (data: any) => void;
    canEdit?: boolean;
    toggleActive?: (id: string, isActive: boolean) => void;
    onToggle?: (id: string, isActive: boolean) => void;
    onToggleStatus?: (id: string, status: string) => void;
    onSetDefault?: (data: any) => void;
    onViewEvents?: (data: any) => void;
    onArchive?: (data: any) => void;
    onViewDetail?: (data: any) => void;
    setShowResetPwd?: (data: any) => void;
    onResetPassword?: (data: any) => void;
    handleResend?: (id: string) => void;
    handleCancel?: (id: string) => void;
    onAcceptChange?: (id: string, val: string) => void;
  }
}
