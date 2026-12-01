"use client";

import { useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import { Save, ToggleLeft } from "lucide-react";
import { Button } from "@/components/shared/Button";
import { Card, CardHeader, CardContent } from "@/components/shared/Card";
import { Switch } from "@/components/shared/Switch";
import { EmptyState } from "@/components/shared/EmptyState";
import { DataTable } from "@/components/shared/DataTable";
import type { ColumnDef } from "@tanstack/react-table";
import {
  useBillingFeatures,
  usePlanFeatures,
  useReplacePlanFeatures,
} from "@/hooks";
import type { Feature } from "@/types/billing";

interface FeatureEdit {
  limit: number | null; // null = unlimited
}

export function FeaturesSection({
  planId,
  orgType,
}: {
  planId: string;
  orgType: string;
}) {
  const t = useTranslations("admin");

  const { data: allFeatures = [], isLoading: registryLoading } =
    useBillingFeatures();
  const features = useMemo(
    () =>
      allFeatures.filter((f) =>
        f.applicableOrgTypes.includes(orgType),
      ),
    [allFeatures, orgType],
  );
  const { data: planFeatures = [], isLoading: planLoading } =
    usePlanFeatures(planId);
  const replaceMutation = useReplacePlanFeatures(planId);

  // edits: key present = feature ON, key absent = feature OFF
  const [edits, setEdits] = useState<Record<string, FeatureEdit>>({});

  const prevSignature = useMemo(
    () =>
      `${planId}:${features.length}:${planFeatures
        .map((pf) => `${pf.featureId}:${pf.limit ?? "null"}`)
        .join("|")}`,
    [features, planFeatures, planId],
  );
  const [signature, setSignature] = useState<string | null>(null);

  if (features.length > 0 && signature !== prevSignature) {
    setSignature(prevSignature);
    const byFeatureId = new Map(planFeatures.map((pf) => [pf.featureId, pf]));
    const init: Record<string, FeatureEdit> = {};
    for (const feature of features) {
      const current = byFeatureId.get(feature.id);
      if (current !== undefined) {
        init[feature.id] = { limit: current.limit };
      }
    }
    setEdits(init);
  }

  const hasChanges = useMemo(() => {
    const byFeatureId = new Map(planFeatures.map((pf) => [pf.featureId, pf]));
    const savedIds = new Set(planFeatures.map((pf) => pf.featureId));
    const editIds = new Set(Object.keys(edits));
    if (savedIds.size !== editIds.size) return true;
    for (const id of editIds) {
      if (!savedIds.has(id)) return true;
      const saved = byFeatureId.get(id);
      const edit = edits[id];
      if ((saved?.limit ?? null) !== (edit?.limit ?? null)) return true;
    }
    return false;
  }, [planFeatures, edits]);

  const save = () => {
    const payload = Object.entries(edits).map(([featureId, edit]) => ({
      featureId,
      limit: edit.limit ?? null,
    }));
    replaceMutation.mutate({ features: payload });
  };

  const toggleFeature = (feature: Feature, on: boolean) => {
    if (on) {
      setEdits((prev) => ({ ...prev, [feature.id]: { limit: null } }));
    } else {
      setEdits((prev) => {
        const next = { ...prev };
        delete next[feature.id];
        return next;
      });
    }
  };

  const setLimit = (featureId: string, limit: number | null) => {
    setEdits((prev) => ({ ...prev, [featureId]: { limit } }));
  };

  const columns: ColumnDef<Feature>[] = [
    {
      id: "name",
      header: t("featureNameColumn") as string,
      cell: ({ row }) => {
        const feature = row.original;
        const isOn = !!edits[feature.id];
        return (
          <span
            className={`text-sm font-medium text-foreground transition-opacity ${isOn ? "opacity-100" : "opacity-50"}`}
          >
            {feature.name}
            {feature.description && (
              <p className="text-xs text-muted-foreground font-normal mt-0.5">
                {feature.description}
              </p>
            )}
          </span>
        );
      },
    },
    {
      id: "included",
      header: t("featureEnabledLabel") as string,
      cell: ({ row }) => {
        const feature = row.original;
        const isOn = !!edits[feature.id];
        return (
          <Switch
            checked={isOn}
            onChange={(next) => toggleFeature(feature, next)}
            aria-label={`${t("featureEnabledLabel")}: ${feature.name}`}
          />
        );
      },
    },
    {
      id: "limit",
      header: t("featureLimitLabel") as string,
      cell: ({ row }) => {
        const feature = row.original;
        const isOn = !!edits[feature.id];
        const edit = edits[feature.id];
        const isUnlimited =
          isOn && feature.supportsLimit && edit?.limit === null;

        if (!isOn) {
          return <span className="text-xs text-muted-foreground">—</span>;
        }

        if (!feature.supportsLimit) {
          return (
            <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              {t("featureOnOnly")}
            </span>
          );
        }

        return (
          <div className="flex items-center gap-3">
            <input
              type="number"
              min="0"
              value={isUnlimited ? "" : (edit?.limit ?? "")}
              disabled={isUnlimited}
              onChange={(e) =>
                setLimit(
                  feature.id,
                  e.target.value === "" ? null : Number(e.target.value),
                )
              }
              placeholder={t("featureUnlimited")}
              className="w-24 rounded-input border border-border bg-card px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-0 disabled:opacity-40 disabled:cursor-not-allowed"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLimit(feature.id, isUnlimited ? 0 : null)}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  isUnlimited
                    ? "bg-primary"
                    : "bg-muted-foreground/30"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                    isUnlimited ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </button>
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {t("featureUnlimited")}
              </span>
            </div>
          </div>
        );
      },
    },
  ];

  return (
    <Card>
      <CardHeader
        title={t("planFeaturesTitle")}
        subtitle={t("planFeaturesDesc")}
        action={
          <Button
            leftIcon={<Save size={16} />}
            onClick={save}
            isLoading={replaceMutation.isPending}
            disabled={!hasChanges}
          >
            {t("saveFeatures")}
          </Button>
        }
      />
      <CardContent className="p-0">
        <DataTable
          columns={columns}
          data={features}
          isLoading={registryLoading || planLoading}
          emptyState={
            <EmptyState
              icon={ToggleLeft}
              title={t("noRegistryFeatures")}
              description={t("noRegistryFeaturesDesc")}
            />
          }
        />
      </CardContent>
    </Card>
  );
}
