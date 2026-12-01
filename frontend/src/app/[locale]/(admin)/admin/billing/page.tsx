"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { PageContainer } from "@/components/shared/PageContainer";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/shared/Button";
import { ROUTES } from "@/constants/routes";
import { usePlatformSettings, useUpdatePlatformSettings, useBillingAppMode, type PlatformSettingsEntity } from "@/hooks";
import { SectionLink } from "@/components/admin/billing/SectionLink";
import { RequirementSetting } from "@/components/admin/billing/RequirementSetting";
import { AppModeSetting } from "@/components/admin/billing/AppModeSetting";

// ── Page ────────────────────────────────────────────────────────────────────

export default function AdminBillingPage() {
  const t = useTranslations("admin");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();
  const updateSettingsMutation = useUpdatePlatformSettings();
  const { data: appMode } = useBillingAppMode();

  const [localEdits, setLocalEdits] = useState<Partial<PlatformSettingsEntity>>(
    {},
  );
  const settings = fetchedSettings ? { ...fetchedSettings, ...localEdits } : null;

  const handleToggle =
    (key: "requireSubscriptionPharmacy" | "requireSubscriptionSupplier") =>
    (checked: boolean) => {
      setLocalEdits((prev) => ({ ...prev, [key]: checked }));
    };

  const handleMode = (mode: "sandbox" | "production") => {
    setLocalEdits((prev) => ({ ...prev, billingMode: mode }));
  };

  const handleEffectiveAt =
    (
      key:
        | "subscriptionRequirementEffectiveAtPharmacy"
        | "subscriptionRequirementEffectiveAtSupplier",
    ) =>
    (value: string | null) => {
      setLocalEdits((prev) => ({ ...prev, [key]: value }));
    };

  const handleSave = () => {
    if (!settings) return;
    updateSettingsMutation.mutate(settings, {
      onSuccess: () => setLocalEdits({}),
    });
  };

  if (loading || !settings) {
    return (
      <PageContainer>
        <PageHeader title={t("billing")} description={t("billingDesc")} />
        <div className="flex items-center justify-center py-12">
          <p className="text-muted-foreground">{t("loadingSettings")}</p>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader
        title={t("billing")}
        description={t("billingDesc")}
        breadcrumb={[{ label: t("title"), href: "/admin" }, { label: t("billing") }]}
      />

      <div className="bg-card rounded-card overflow-hidden">
        {/* ── Identity header ── */}
        <div className="px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-foreground truncate">
              {t("billingOverviewTitle")}
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              {t("billingOverviewDesc")}
            </p>
          </div>
        </div>

        <div className="border-t border-border" />

        {/* ── Billing settings ── */}
        <div className="px-6 py-5 space-y-8">
          <AppModeSetting
            mode={settings.billingMode}
            disabled={!settings.billingEnabled}
            onChange={handleMode}
            providerName={appMode?.provider?.name}
            providerEnvironment={appMode?.provider?.environment}
          />

          <div>
            <p className="text-sm font-semibold text-foreground">
              {t("subscriptionRequirementsTitle")}
            </p>
            <div className="mt-2 grid grid-cols-1 lg:grid-cols-2 gap-x-12 gap-y-6">
              <RequirementSetting
                id="require-subscription-pharmacy"
                label={t("subscriptionRequirementsPharmacy")}
                required={!!settings.requireSubscriptionPharmacy}
                effectiveAt={settings.subscriptionRequirementEffectiveAtPharmacy}
                onRequired={handleToggle("requireSubscriptionPharmacy")}
                onEffectiveAt={handleEffectiveAt(
                  "subscriptionRequirementEffectiveAtPharmacy",
                )}
                immediateLabel={t(
                  "subscriptionRequirementsEffectiveImmediateSwitch",
                )}
                effectiveLabel={t("subscriptionRequirementsEffective")}
              />

              <RequirementSetting
                id="require-subscription-supplier"
                label={t("subscriptionRequirementsSupplier")}
                required={!!settings.requireSubscriptionSupplier}
                effectiveAt={settings.subscriptionRequirementEffectiveAtSupplier}
                onRequired={handleToggle("requireSubscriptionSupplier")}
                onEffectiveAt={handleEffectiveAt(
                  "subscriptionRequirementEffectiveAtSupplier",
                )}
                immediateLabel={t(
                  "subscriptionRequirementsEffectiveImmediateSwitch",
                )}
                effectiveLabel={t("subscriptionRequirementsEffective")}
              />
            </div>
          </div>
        </div>

        <div className="border-t border-border" />

        {/* ── Configuration links ── */}
        <div className="px-6 py-5 space-y-3">
          <SectionLink
            label={t("billingProvidersSection")}
            description={t("billingProvidersSectionDesc")}
            onClick={() => router.push(ROUTES.ADMIN_BILLING_PROVIDERS)}
          />
          <SectionLink
            label={t("billingPlansSection")}
            description={t("billingPlansSectionDesc")}
            onClick={() => router.push(ROUTES.ADMIN_BILLING_PLANS)}
          />
          <SectionLink
            label={t("billingFeaturesSection")}
            description={t("billingFeaturesSectionDesc")}
            onClick={() => router.push(ROUTES.ADMIN_BILLING_FEATURES)}
          />
        </div>

        {/* ── Footer ── */}
        <div className="px-6 py-4 border-t border-border flex justify-end">
          <Button
            variant="primary"
            isLoading={updateSettingsMutation.isPending}
            onClick={handleSave}
          >
            {tCommon("saveChanges")}
          </Button>
        </div>
      </div>
    </PageContainer>
  );
}
