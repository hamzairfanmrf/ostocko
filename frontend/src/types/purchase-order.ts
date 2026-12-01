export type PurchaseOrderStatus = 'PENDING' | 'PARTIAL' | 'DELIVERED' | 'CANCELLED';

export interface PurchaseOrderItem {
  id: string;
  rfqItemId: string;
  quotationItemId: string;
  quantity: number;
  unitPrice: number;
  rfqItem: {
    id: string;
    productName: string;
    quantity: number;
    specifications?: string | null;
  };
  quotationItem: {
    id: string;
    unitPrice: number;
    availability: string;
    availableQuantity?: number | null;
    discountPercent?: number | null;
  };
  currency?: string | null;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: PurchaseOrderStatus;
  notes?: string | null;
  createdAt: string;
  updatedAt: string;
  rfqId: string;
  supplierOrgId: string | null;
  externalSupplierId: string | null;
  organizationId: string;
  supplierOrg: {
    id: string;
    name: string;
    email: string;
  } | null;
  externalSupplier: {
    id: string;
    name: string;
    email: string | null;
  } | null;
  rfq: {
    id: string;
    rfqNumber: string;
    title: string;
    status: string;
    description?: string | null;
  };
  createdBy: {
    id: string;
    firstName: string;
    lastName: string;
  };
  items: PurchaseOrderItem[];
}

export const PURCHASE_ORDER_STATUS_LABELS: Record<PurchaseOrderStatus, string> = {
  PENDING: 'Pending Delivery',
  PARTIAL: 'Partially Delivered',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export const PURCHASE_ORDER_STATUS_VARIANTS: Record<PurchaseOrderStatus, 'muted' | 'info' | 'warning' | 'success' | 'destructive'> = {
  PENDING: 'info',
  PARTIAL: 'warning',
  DELIVERED: 'success',
  CANCELLED: 'destructive',
};
