/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useCallback, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  useAdminVerificationList,
  useAdminVerificationPolicy,
  useAdminUpdateVerificationPolicy,
} from "@/hooks";
import { PageContainer } from "@/components/shared/PageContainer";
import { PageHeader } from "@/components/shared/PageHeader";
import { DataTable } from "@/components/shared/DataTable";
import { VerificationStatusBadge } from "@/components/verification/VerificationStatusBadge";
import { Button } from "@/components/shared/Button";
import {
  FilterPopover,
  FilterSelectField,
  DateRangeField,
} from "@/components/shared/FilterPopover";
import { FormInput } from "@/components/shared/FormInput";
import { FilterSelect } from "@/components/shared/FilterSelect";
import { Pagination } from "@/components/shared/Pagination";
import { Switch } from "@/components/shared/Switch";
import { Settings, X } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { OrgIdentityPopover } from "@/components/organization/OrgIdentityPopover";
import { ROUTES } from "@/constants/routes";
import { useRouteSearch } from "@/hooks/useRouteSearch";
import { useListFilters } from "@/hooks/useListFilters";
import type {
  AdminVerificationListItem,
  VerificationDocumentType,
  VerificationPolicy,
} from "@/types/verification";
import { type ColumnDef, type SortingState } from "@tanstack/react-table";
import { toast } from '@/lib/toast';

export default function AdminVerificationPage() {
  const t = useTranslations("adminVerification");
  const tAdmin = useTranslations("admin");
  const tFilters = useTranslations("filters");
  const router = useRouter();
 const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
const { debouncedSearch, setSearch } = useRouteSearch();
const [sortBy, setSortBy] = useState("createdAt");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const filters = useListFilters();
  const [showPolicyModal, setShowPolicyModal] = useState(false);

  const { data, isLoading } = useAdminVerificationList({
    page,
    limit: pageSize,
    search: debouncedSearch || undefined,
    status: filters.filters.status || undefined,
    sortBy,
    order,
    dateField: filters.filters.dateField || undefined,
    dateFrom: filters.filters.dateFrom || undefined,
    dateTo: filters.filters.dateTo || undefined,
  });

  const organizations = data?.data ?? [];
  const meta = data?.meta;

  const sorting: SortingState = sortBy ? [{ id: sortBy, desc: order === "desc" }] : [];

  const scrollToTop = useCallback(() => {
    const el = document.querySelector('[data-datatable-scroll]') as HTMLElement | null;
    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSortingChange = useCallback((next: SortingState) => {
    const s = next[0];
    setPage(1);
    scrollToTop();
    if (!s) return;
    setSortBy(s.id);
    setOrder(s.desc ? 'desc' : 'asc');
  }, [scrollToTop]);

  const handleApplyFilters = useCallback(() => {
    filters.apply(() => {
      setPage(1);
      scrollToTop();
    });
  }, [filters, scrollToTop]);

  const handleResetFilters = useCallback(() => {
    filters.reset(() => {
      setPage(1);
      scrollToTop();
    });
  }, [filters, scrollToTop]);

  const handleClearFilters = useCallback(() => {
    setSearch("");
    filters.clearFilters();
    setPage(1);
    scrollToTop();
  }, [filters, setSearch, scrollToTop]);

  useEffect(() => {
    setPage(1);
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [debouncedSearch]);

  const columns: ColumnDef<AdminVerificationListItem>[] = [
    {
      accessorKey: "name",
      header: t("columnOrganization"),
      cell: ({ row }) => (
        <div>
          <OrgIdentityPopover
            orgId={row.original.id}
            name={row.original.name}
            href={ROUTES.ADMIN_ORGANIZATION_DETAIL(row.original.id)}
          >
            <span className="text-sm font-medium text-foreground">
              {row.original.name}
            </span>
          </OrgIdentityPopover>
          <div className="text-xs text-muted-foreground">
            {row.original.type}
          </div>
        </div>
      ),
    },
    {
      accessorKey: "owner.email",
      enableSorting: false,
      header: t("columnOwner"),
      cell: ({ row }) => (
        <div className="text-sm text-foreground">
          {row.original.owner?.email ?? "-"}
        </div>
      ),
    },
    {
      accessorKey: "status",
      header: t("columnStatus"),
      cell: ({ row }) => (
        <VerificationStatusBadge status={row.original.status} />
      ),
    },
    {
      accessorKey: "submittedAt",
      enableSorting: false,
      header: t("columnSubmitted"),
      cell: ({ row }) => (
        <div className="text-sm text-foreground">
          {row.original.submittedAt
            ? new Date(row.original.submittedAt).toLocaleDateString()
            : "-"}
        </div>
      ),
    },
    {
      accessorKey: "verificationDeadline",
      enableSorting: false,
      header: t("columnDeadline"),
      cell: ({ row }) => (
        <div className="text-sm text-foreground">
          {row.original.verificationDeadline
            ? new Date(row.original.verificationDeadline).toLocaleDateString()
            : "-"}
        </div>
      ),
    },
  ];

  const statusOptions = [
    { value: "", label: t("filterAll") },
    { value: "PENDING_VERIFICATION", label: t("statusPendingVerification") },
    { value: "UNDER_REVIEW", label: t("statusUnderReview") },
    { value: "ACTION_REQUIRED", label: t("statusActionRequired") },
    { value: "VERIFIED", label: t("statusVerified") },
    { value: "SUSPENDED", label: t("statusSuspended") },
  ];

  return (
    <PageContainer className="flex flex-col flex-1 min-h-0 overflow-hidden">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        breadcrumb={[
          { label: tAdmin("title"), href: "/admin" },
          { label: t("title") },
        ]}
        actions={
          <Button onClick={() => setShowPolicyModal(true)} leftIcon={<Settings size={16} />} className="max-sm:h-8 max-sm:px-3 max-sm:text-xs shrink-0">
            Policy
          </Button>
        }
      />

      <DataTable
        fillHeight
        columns={columns}
        data={organizations}
        isLoading={isLoading}
        onRowClick={(row) =>
          router.push(ROUTES.ADMIN_VERIFICATION_DETAIL(row.id))
        }
        manualSorting
        sorting={sorting}
        onSortingChange={handleSortingChange}
        mobileView="cards"
        mobileColumns={['name', 'status', 'submittedAt', 'verificationDeadline']}
        hasActiveFilters={Boolean(debouncedSearch || filters.hasActiveFilters)}
        onClearFilters={handleClearFilters}
        filterOpen={filters.open}
        onFilterOpenChange={(open) => (open ? filters.openPopover() : filters.closePopover())}
        filterActiveCount={filters.activeCount}
        filterPanel={
          <FilterPopover
            onApply={handleApplyFilters}
            onReset={handleResetFilters}
          >
            <FilterSelectField
              label={t("filterStatus")}
              value={filters.draft.status ?? ""}
              onChange={(v) => filters.setDraftField("status", v || undefined)}
              options={statusOptions
                .filter((o) => o.value !== "")
                .map((o) => ({ value: o.value, label: o.label }))}
              placeholder={t("filterStatus")}
            />
            <DateRangeField
              dateFieldValue={filters.draft.dateField ?? "createdAt"}
              onDateFieldChange={(v) => filters.setDraftField("dateField", v || undefined)}
              dateFieldOptions={[
                { value: "createdAt", label: tFilters("dateFieldCreatedAt") },
                { value: "updatedAt", label: tFilters("dateFieldUpdatedAt") },
              ]}
              dateFieldLabel={tFilters("dateField")}
              range={{
                from: filters.draft.dateFrom,
                to: filters.draft.dateTo,
              }}
              onRangeChange={(range) => {
                filters.setDraftField("dateFrom", range.from);
                filters.setDraftField("dateTo", range.to);
              }}
            />
          </FilterPopover>
        }
        emptyState={
          <EmptyState
            icon={Settings}
            title={t("noVerifications")}
            description={t("noVerificationsDesc")}
          />
        }
      />

      <div className="shrink-0 pt-4">
        <Pagination
          currentPage={page}
          totalPages={meta?.totalPages ?? 1}
          pageSize={pageSize}
          totalItems={meta?.total}
          onPageChange={(p) => {
            setPage(p);
            scrollToTop();
          }}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
            scrollToTop();
          }}
          disabled={isLoading}
        />
      </div>

      <VerificationPolicySheet
        isOpen={showPolicyModal}
        onClose={() => setShowPolicyModal(false)}
      />
    </PageContainer>
  );
}

function VerificationPolicySheet({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("adminVerification");
  const tCommon = useTranslations("common");
  const { data: policy } = useAdminVerificationPolicy();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative ml-auto h-full w-[560px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">
            {t("policyModalTitle")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground"
          >
            <X size={15} />
          </button>
        </div>

        {policy ? (
          <VerificationPolicyForm policy={policy} onClose={onClose} />
        ) : (
          <div className="flex-1 overflow-y-auto px-6 py-6 flex items-center justify-center">
            <p className="text-muted-foreground">{tCommon("loading")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

function VerificationPolicyForm({
  policy,
  onClose,
}: {
  policy: VerificationPolicy;
  onClose: () => void;
}) {
  const t = useTranslations("adminVerification");
  const tCommon = useTranslations("common");
  const updateMutation = useAdminUpdateVerificationPolicy();

  const [verificationEnabled, setVerificationEnabled] = useState(
    policy.verificationEnabled,
  );
  const [activationPolicy, setActivationPolicy] = useState<
    "IMMEDIATE" | "GRACE_PERIOD"
  >(policy.activationPolicy);
  const [gracePeriodDays, setGracePeriodDays] = useState(
    policy.gracePeriodDays ?? 30,
  );
  const [documents, setDocuments] = useState<VerificationPolicy["documents"]>(
    policy.documents ?? [],
  );

  const documentTypeLabels: Record<VerificationDocumentType, string> = {
    REGISTRE_DE_COMMERCE: t("documentTypeRegistreDeCommerce"),
    NIF: t("documentTypeNif"),
    NIS: t("documentTypeNis"),
  };

  const documentTitle = (doc: VerificationPolicy["documents"][number]) =>
    doc.label || documentTypeLabels[doc.documentType];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateMutation.mutateAsync({
        verificationEnabled,
        activationPolicy,
        gracePeriodDays:
          activationPolicy === "GRACE_PERIOD" ? gracePeriodDays : undefined,
        documents: documents.map((d) => ({
          documentType: d.documentType,
          requirement: d.enabled ? "REQUIRED" : "OPTIONAL",
          enabled: d.enabled,
        })),
      });
      toast.success(t("policyUpdated"));
      onClose();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t("policyUpdateError"),
      );
    }
  };

  return (
    <>
      <form
        id="verification-policy-sheet"
        onSubmit={handleSubmit}
        className="flex-1 overflow-y-auto px-6 py-6 space-y-6"
      >
        <div>
          <label className="flex items-center gap-3 cursor-pointer">
            <Switch
              checked={verificationEnabled}
              onChange={setVerificationEnabled}
              aria-label={t("enableVerification")}
            />
            <span className="text-sm font-medium text-foreground">
              {t("enableVerification")}
            </span>
          </label>
          <p className="text-xs text-muted-foreground mt-1 ml-12">
            {t("enableVerificationHelp")}
          </p>
        </div>

        {verificationEnabled && (
          <>
            <div>
              <label className="text-sm font-medium text-foreground block mb-3">
                {t("existingOrganizations")}
              </label>
              <FilterSelect
                value={activationPolicy}
                onChange={(value) =>
                  setActivationPolicy(value as "IMMEDIATE" | "GRACE_PERIOD")
                }
                options={[
                  { value: "IMMEDIATE", label: t("applyImmediate") },
                  { value: "GRACE_PERIOD", label: t("giveGracePeriod") },
                ]}
                className="w-full"
              />
            </div>

            {activationPolicy === "GRACE_PERIOD" && (
              <div>
                <FormInput
                  label={t("gracePeriodLabel")}
                  type="number"
                  min={1}
                  value={gracePeriodDays}
                  onChange={(e) =>
                    setGracePeriodDays(parseInt(e.target.value) || 30)
                  }
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {t("gracePeriodHelp")}
                </p>
              </div>
            )}

            <div>
              <label className="text-sm font-medium text-foreground block mb-3">
                {t("documentRequirements")}
              </label>
              <div className="space-y-3">
                {documents.map((doc) => (
                  <div
                    key={doc.documentType}
                    className="flex items-center justify-between gap-3 rounded-card border border-border bg-card/50 p-4"
                  >
                    <div className="flex-1">
                      <p className="text-sm font-medium text-foreground">
                        {documentTitle(doc)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {doc.enabled ? t("docRequired") : t("docOptional")}
                      </p>
                    </div>
                    <Switch
                      checked={doc.enabled}
                      onChange={(checked) =>
                        setDocuments((prev) =>
                          prev.map((d) =>
                            d.documentType === doc.documentType
                              ? {
                                  ...d,
                                  enabled: checked,
                                  requirement: checked
                                    ? "REQUIRED"
                                    : "OPTIONAL",
                                }
                              : d,
                          ),
                        )
                      }
                      aria-label={documentTitle(doc)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </form>

      <div className="px-6 py-4 border-t border-border shrink-0">
        <div className="flex items-center justify-between">
          <Button variant="outline" onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="submit"
            form="verification-policy-sheet"
            isLoading={updateMutation.isPending}
          >
            {t("savePolicy")}
          </Button>
        </div>
      </div>
    </>
  );
}
