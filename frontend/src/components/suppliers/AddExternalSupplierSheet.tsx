// Thin wrapper for backwards compatibility – delegates to ExternalSupplierSheet with conditional logic
import { ExternalSupplierSheet } from './ExternalSupplierSheet';

export function AddExternalSupplierSheet(props: { isOpen: boolean; onClose: () => void }) {
  return <ExternalSupplierSheet mode="create" {...props} />;
}
