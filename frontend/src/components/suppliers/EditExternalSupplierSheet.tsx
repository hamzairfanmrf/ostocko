// Thin wrapper for backwards compatibility – delegates to ExternalSupplierSheet with conditional logic
import { ExternalSupplierSheet } from './ExternalSupplierSheet';
import type { Supplier } from '@/hooks/useSuppliers';

export function EditExternalSupplierSheet(props: { isOpen: boolean; onClose: () => void; supplier: Supplier }) {
  return <ExternalSupplierSheet mode="edit" {...props} />;
}
