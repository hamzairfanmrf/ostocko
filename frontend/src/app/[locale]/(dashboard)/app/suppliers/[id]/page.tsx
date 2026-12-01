'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Building2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { ActionMenuCell } from '@/components/shared/DataTable';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { Button } from '@/components/shared/Button';
import { SimplePageSkeleton } from '@/components/shared/skeletons';
import { ROUTES } from '@/constants/routes';
import { useSupplier, useDeleteExternalSupplier } from '@/hooks/useSuppliers';
import { EditExternalSupplierSheet } from '@/components/suppliers/EditExternalSupplierSheet';
import { OrgProfileCard } from '@/components/organization/OrgProfileCard';
import { SupplierPublicTabs } from '@/components/organization/SupplierPublicTabs';
import { ExternalSupplierTabs } from '@/components/organization/ExternalSupplierTabs';

export default function SupplierDetailPage() {
  const t = useTranslations('supplierDetail');
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string | undefined;
  const [showDelete, setShowDelete] = useState(false);
  const [showEdit, setShowEdit] = useState(false);

  const { data: supplier, isLoading, isError, refetch } = useSupplier(id);
  const { mutate: deleteSupplier, isPending: isDeleting } = useDeleteExternalSupplier();

  if (isLoading) return <SimplePageSkeleton />;

  if (isError || !supplier) {
    return (
      <PageContainer>
        <PageHeader
          title={t('supplier')}
          backHref={ROUTES.SUPPLIERS}
          breadcrumb={[{ label: t('suppliers'), href: ROUTES.SUPPLIERS }, { label: t('detail') }]}
        />
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Building2 className="text-destructive mb-4" size={48} />
          <h3 className="text-lg font-semibold text-foreground mb-2">{t('failedToLoad')}</h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            Unable to load this supplier. Please try again.
          </p>
          <Button variant="outline" onClick={() => refetch()}>{t('retry')}</Button>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={null}
        backHref={ROUTES.SUPPLIERS}
        breadcrumb={undefined}
        actions={
          supplier.type === 'EXTERNAL' ? (
            <ActionMenuCell
              actions={[
                { label: t('edit'), onClick: () => setShowEdit(true) },
                { label: t('delete'), onClick: () => setShowDelete(true), destructive: true },
              ]}
            />
          ) : undefined
        }
      />

      {showDelete && (
        <ConfirmDialog
          isOpen={showDelete}
          onClose={() => setShowDelete(false)}
          onConfirm={() =>
            deleteSupplier(supplier.id, { onSuccess: () => router.push(ROUTES.SUPPLIERS) })
          }
          title={t('deleteSupplier')}
          message={t('areYouSureDelete', { name: supplier.name })}
          confirmLabel={t('deleteConfirmLabel')}
          variant="danger"
          isLoading={isDeleting}
        />
      )}

      <div className="space-y-6">

        {/* ── General Information ── */}
        {supplier.type === 'PLATFORM' ? (
          <OrgProfileCard orgId={supplier.id} />
        ) : (
          <OrgProfileCard externalSupplier={supplier} />
        )}

        {/* ── Unified Catalog & Products (both PLATFORM and EXTERNAL) ── */}
        {supplier.type === 'EXTERNAL' ? (
          <ExternalSupplierTabs externalSupplierId={supplier.id} />
        ) : (
          <SupplierPublicTabs orgId={supplier.id} />
        )}

      </div>

      {showEdit && supplier.type === 'EXTERNAL' && (
        <EditExternalSupplierSheet
          isOpen={showEdit}
          onClose={() => { setShowEdit(false); refetch(); }}
          supplier={supplier}
        />
      )}
    </PageContainer>
  );
}
