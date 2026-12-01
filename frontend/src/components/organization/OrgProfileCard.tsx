'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Card } from '@/components/shared/Card';
import { Button } from '@/components/shared/Button';
import { LoadingSpinner } from '@/components/shared/LoadingSpinner';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import { StepNumber } from '@/components/shared/StepNumber';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { usePublicOrgProfile } from '@/hooks';
import { getOrgTypeLabel } from '@/lib/org-type';
import { formatCurrency } from '@/lib/utils';
import type { PublicOrgProfile } from '@/types/organization-profile';
import type { VerificationDocumentReviewStatus } from '@/types/verification';
import type { Supplier } from '@/hooks/useSuppliers';

function DocBadge({
  uploaded,
  status,
}: {
  uploaded: boolean;
  status: VerificationDocumentReviewStatus | null;
}) {
  const t = useTranslations('verification');
  if (status) {
    const map: Record<string, { label: string; cls: string }> = {
      APPROVED: { label: t('reviewAPPROVED'), cls: 'bg-success/10 text-success' },
      REJECTED: { label: t('reviewREJECTED'), cls: 'bg-destructive/10 text-destructive' },
      PENDING: { label: t('reviewPENDING'), cls: 'bg-warning/10 text-warning' },
    };
    const badge = map[status];
    return (
      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}>
        {badge.label}
      </span>
    );
  }
  const variant = uploaded
    ? 'bg-success/10 text-success'
    : 'bg-warning/10 text-warning';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${variant}`}>
      {t(uploaded ? 'present' : 'missing')}
    </span>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        {label}
      </p>
      <p className="mt-1 text-sm text-foreground break-words">{value || '\u2014'}</p>
    </div>
  );
}

export function OrgProfileCard({
  orgId,
  profile: providedProfile,
  externalSupplier,
}: {
  orgId?: string;
  profile?: PublicOrgProfile | null;
  externalSupplier?: Supplier;
}) {
  const t = useTranslations('organization');
  const tVerification = useTranslations('verification');

  // Build a synthetic PublicOrgProfile from an external supplier record so the
  // same card layout can render for external suppliers (no verification data).
  const syntheticProfile: PublicOrgProfile | undefined = externalSupplier
    ? {
        id: externalSupplier.id,
        name: externalSupplier.name,
        type: 'SUPPLIER',
        status: 'ACTIVE',
        email: externalSupplier.email,
        phone: externalSupplier.phone,
        address: externalSupplier.address,
        city: externalSupplier.city,
        municipality: externalSupplier.municipality,
        state: externalSupplier.state,
        country: externalSupplier.country,
        pinCode: null,
        website: externalSupplier.website,
        logoUrl: null,
        currency: null,
        contactPerson: externalSupplier.contactPerson,
        contactEmail: externalSupplier.contactEmail,
        contactPhone: externalSupplier.contactPhone,
        contactUser: null,
        createdAt: externalSupplier.createdAt,
        verification: null,
        stats: { orderCount: 0, totalSpent: 0, currency: null },
        performance: null,
        documents: [],
      }
    : undefined;

  const { data: fetchedProfile, isLoading, isError, refetch } = usePublicOrgProfile(
    orgId,
    !providedProfile && !externalSupplier,
  );
  const profile = syntheticProfile ?? providedProfile ?? fetchedProfile;
  const isExternal = !!externalSupplier;

  // Hooks must be before any early return (Rules of Hooks)
  type TabKey = 'org' | 'contact' | 'location';
  const [activeTab, setActiveTab] = useState<TabKey>('org');

  if (!providedProfile && !externalSupplier && isLoading) {
    return (
      <Card>
        <div className="flex items-center justify-center py-20">
          <LoadingSpinner size="lg" />
        </div>
      </Card>
    );
  }

  if (isError || !profile) {
    return (
      <Card>
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <h3 className="text-lg font-semibold text-foreground mb-2">
            {t('profileLoadError')}
          </h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            {t('profileLoadErrorDesc')}
          </p>
          <Button variant="outline" onClick={() => refetch()}>
            {t('retry')}
          </Button>
        </div>
      </Card>
    );
  }

  const isSupplier = profile.type === 'SUPPLIER';

  const tabDefs: { key: TabKey; label: string }[] = [
    { key: 'org', label: t('tabOrganization') },
    { key: 'contact', label: t('tabContact') },
    { key: 'location', label: t('tabLocation') },
  ];

  return (
    <Card className="overflow-hidden">
      {/* ── Identity header ── */}
      <div className="px-6 py-5 flex flex-col sm:flex-row items-center gap-5">
        <OrgAvatar name={profile.name} logoUrl={profile.logoUrl} size={72} />
        <div className="flex-1 min-w-0 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <h1 className="text-2xl font-bold text-foreground truncate">
              {profile.name}
            </h1>
            {!isExternal && <VerificationStatusBadge simplified status={profile.verification?.status ?? null} />}
          </div>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1.5">
            <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground">
              {isExternal ? t('external') : getOrgTypeLabel(profile.type, t)}
            </span>
            <span className="text-sm text-muted-foreground">
              {t('joined', {
                date: new Date(profile.createdAt).toLocaleDateString(undefined, {
                  month: 'long',
                  year: 'numeric',
                }),
              })}
            </span>
          </div>
        </div>
        {!isExternal && (
          <div className="flex shrink-0 items-center gap-6">
            {isSupplier ? (
              <>
                <div className="text-center sm:text-right">
                  <p className="text-xs text-muted-foreground">{t('performanceScore')}</p>
                  <p className="text-xl font-bold text-foreground">
                    {profile.performance?.performanceScore ?? '—'}
                  </p>
                </div>
                <div className="h-10 w-px bg-border" />
                <div className="text-center sm:text-right">
                  <p className="text-xs text-muted-foreground">{t('fulfillmentRate')}</p>
                  <p className="text-xl font-bold text-foreground">
                    {profile.performance?.fulfillmentRate != null
                      ? `${profile.performance.fulfillmentRate}%`
                      : '—'}
                  </p>
                </div>
                <div className="h-10 w-px bg-border" />
              </>
            ) : (
              <>
                <div className="text-center sm:text-right">
                  <p className="text-xs text-muted-foreground">{t('totalSpent')}</p>
                  <p className="text-xl font-bold text-foreground">
                    {profile.restricted ? '—' : formatCurrency(profile.stats.totalSpent, profile.stats.currency)}
                  </p>
                </div>
                <div className="h-10 w-px bg-border" />
              </>
            )}
            <div className="text-center sm:text-right">
              <p className="text-xs text-muted-foreground">{isSupplier ? t('ordersReceived') : t('ordersPlaced')}</p>
              <p className="text-xl font-bold text-foreground">
                {profile.restricted ? '—' : profile.stats.orderCount}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── Divider ── */}
      <div className="border-t border-border" />

      {/* ── Body: tabbed details (left) + verification (right) ── */}
      <div className={`grid grid-cols-1 divide-y divide-border ${isExternal ? '' : 'lg:grid-cols-3 lg:divide-y-0 lg:divide-x'}`}>
        {/* Left: tabbed data */}
        <div className={isExternal ? '' : 'lg:col-span-2'}>
          <div className="flex items-center gap-6 px-6 pt-3 border-b border-border overflow-x-auto">
            {tabDefs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`relative pb-2.5 text-sm font-medium whitespace-nowrap transition-colors border-b-2 ${activeTab === tab.key ? 'border-primary text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="px-6 py-5">
            {activeTab === 'org' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <DetailRow label={t('organizationNameLabel')} value={profile.name} />
                  <DetailRow label={t('emailLabel')} value={profile.email ?? ''} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <DetailRow label={t('phoneNumber')} value={profile.phone ?? ''} />
                  <DetailRow label={t('websiteLabel')} value={profile.website ?? ''} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {isExternal && externalSupplier?.taxId && <DetailRow label={t('taxId')} value={externalSupplier.taxId} />}
                  <DetailRow label={t('preferredCurrency')} value={profile.currency ?? ''} />
                </div>
              </div>
            )}
            {activeTab === 'contact' && (
              <div className="space-y-6">
                {profile.contactUser ? (
                  <div className="flex items-center gap-4 p-4 rounded-lg border border-border bg-muted/30">
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary shrink-0">
                      {(profile.contactUser.firstName?.[0] ?? '') + (profile.contactUser.lastName?.[0] ?? '') || profile.contactUser.email[0]?.toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">
                        {profile.contactUser.firstName} {profile.contactUser.lastName}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{profile.contactUser.email}</p>
                      {profile.contactUser.phone && <p className="text-xs text-muted-foreground">{profile.contactUser.phone}</p>}
                    </div>
                    {profile.contactUser.emailVerified ? (
                      <span className="shrink-0 inline-flex items-center rounded-full bg-success/10 text-success px-2.5 py-0.5 text-xs font-medium">{tVerification('statusVerified')}</span>
                    ) : (
                      <span className="shrink-0 inline-flex items-center rounded-full bg-warning/10 text-warning px-2.5 py-0.5 text-xs font-medium">{tVerification('statusUnverified')}</span>
                    )}
                  </div>
                ) : profile.contactPerson || profile.contactEmail || profile.contactPhone ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <DetailRow label={t('contactPerson')} value={profile.contactPerson ?? '—'} />
                    <DetailRow label={t('contactEmail')} value={profile.contactEmail ?? '—'} />
                    <DetailRow label={t('contactPhone')} value={profile.contactPhone ?? '—'} />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground py-4 text-center">{t('noContactPerson')}</p>
                )}
              </div>
            )}
            {activeTab === 'location' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <DetailRow label={t('countryLabel')} value={profile.country ?? ''} />
                  <DetailRow label={t('stateLabel')} value={profile.state ?? ''} />
                  <DetailRow label={t('cityLabel')} value={profile.city ?? ''} />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <DetailRow label={t('municipalityLabel')} value={profile.municipality ?? ''} />
                  <DetailRow label={t('pinCodeLabel')} value={profile.pinCode ?? ''} />
                  <DetailRow label={t('addressLabel')} value={profile.address ?? ''} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: verification — always visible on desktop, stacked on mobile */}
        {!isExternal && (
          <div className="lg:col-span-1 flex flex-col">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-foreground">{tVerification('title')}</h2>
              <VerificationStatusBadge simplified status={profile.verification?.status ?? null} />
            </div>
            {profile.documents.length === 0 ? (
              <div className="px-5 py-8 text-center flex-1">
                <p className="text-sm text-muted-foreground">{t('noDocuments')}</p>
              </div>
            ) : (
              <ol className="px-5 py-4 flex-1">
                {profile.documents.map((doc, i) => (
                  <li key={doc.documentType} className={`flex items-center gap-3 py-2.5 ${i > 0 ? 'border-t border-border' : ''}`}>
                    <StepNumber step={i} current={doc.uploaded ? i + 1 : i - 1} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm truncate font-medium text-foreground">{doc.label}</p>
                      <p className="text-xs text-muted-foreground truncate">{doc.documentType === 'REGISTRE_DE_COMMERCE' ? (doc.documentNumber ?? '-') : '-'}</p>
                    </div>
                    <DocBadge uploaded={doc.uploaded} status={doc.reviewStatus} />
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
