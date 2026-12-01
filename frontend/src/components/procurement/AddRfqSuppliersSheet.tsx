'use client';

import { useMemo, useState } from 'react';
import { FormSheet } from '@/components/shared/FormSheet';
import { SupplierList } from './SupplierList';
import { useAddRfqSuppliers, type AddSuppliersInput } from '@/hooks/useRFQs';
import type { Rfq } from '@/types/rfq';
import type { CatalogMapping } from './CatalogMappingSheet';
import { useTranslations } from 'next-intl';

interface AddRfqSuppliersSheetProps {
  onClose: () => void;
  rfq: Rfq;
}

export function AddRfqSuppliersSheet({ onClose, rfq }: AddRfqSuppliersSheetProps) {
  const t = useTranslations('procurement');
  const addSuppliers = useAddRfqSuppliers();

  const alreadyPlatformIds = useMemo(
    () => (rfq.invitations?.map((inv) => inv.supplierOrg?.id).filter(Boolean) as string[]) ?? [],
    [rfq],
  );
  const alreadyExternalIds = useMemo(
    () =>
      (rfq.externalInvitations?.map((inv) => inv.externalSupplier.id).filter(Boolean) as string[]) ??
      [],
    [rfq],
  );
  const disabledIds = useMemo(
    () => new Set([...alreadyPlatformIds, ...alreadyExternalIds]),
    [alreadyPlatformIds, alreadyExternalIds],
  );

  const [selectedPlatformIds, setSelectedPlatformIds] = useState<string[]>(alreadyPlatformIds);
  const [selectedExternalIds, setSelectedExternalIds] = useState<string[]>(alreadyExternalIds);
  const [catalogMappings, setCatalogMappings] = useState<CatalogMapping[]>([]);

  const newPlatformIds = selectedPlatformIds.filter((id) => !alreadyPlatformIds.includes(id));
  const newExternalIds = selectedExternalIds.filter((id) => !alreadyExternalIds.includes(id));

  const handleSubmit = async () => {
    if (newPlatformIds.length === 0 && newExternalIds.length === 0) {
      onClose();
      return;
    }

    const payload: AddSuppliersInput = {};
    if (newPlatformIds.length) payload.supplierIds = newPlatformIds;
    if (newExternalIds.length) payload.externalSupplierIds = newExternalIds;

    const mappings = catalogMappings
      .filter((m) => newExternalIds.includes(m.externalSupplierId))
      .map((mapping) => ({
        externalSupplierId: mapping.externalSupplierId,
        mappedItems: mapping.mappedItems.map((item) => {
          const itemIndex = rfq.items.findIndex((ri) => ri.id === item.rfqItemId);
          return {
            itemIndex,
            catalogProductId: item.catalogProductId,
            productName: item.catalogProductName,
            unitPrice: item.unitPrice,
            discountPercent: item.discountPercent ?? undefined,
            quantity: item.quantity ?? undefined,
            promoQuantity: item.promoQuantity ?? undefined,
            freeQuantity: item.freeQuantity ?? undefined,
            manufacturer: item.manufacturer ?? undefined,
          };
        }),
      }));
    if (mappings.length) payload.supplierMappings = mappings;

    await addSuppliers.mutateAsync({ rfqId: rfq.id, data: payload });
    onClose();
  };

  return (
    <FormSheet
      title={t('inviteSupplier')}
      onClose={onClose}
      onSubmit={() => void handleSubmit()}
      isSubmitting={addSuppliers.isPending}
      submitDisabled={newPlatformIds.length === 0 && newExternalIds.length === 0}
      submitLabel={t('addSuppliers')}
      width="w-full sm:w-[640px]"
    >
      <SupplierList
        selectedIds={selectedPlatformIds}
        onChange={setSelectedPlatformIds}
        externalSupplierIds={selectedExternalIds}
        onExternalChange={setSelectedExternalIds}
        catalogMappings={catalogMappings}
        onCatalogMappingsChange={setCatalogMappings}
        rfqItems={rfq.items}
        disabledIds={disabledIds}
      />
    </FormSheet>
  );
}