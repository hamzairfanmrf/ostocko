'use client';

import { useState, useEffect, useMemo } from 'react';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { FormInput } from '@/components/shared/FormInput';
import { FormSelect } from '@/components/shared/FormSelect';
import { PhoneInput } from '@/components/shared/PhoneInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { Button } from '@/components/shared/Button';
import { Card } from '@/components/shared/Card';
import { GeoFields } from '@/components/shared';
import { SearchableSelect } from '@/components/shared/SearchableSelect';
import { StepNumber } from '@/components/shared/StepNumber';
import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import {
  organizationProfileSchema,
  type OrganizationProfileInput,
} from '@/schemas/organization';
import {
  useOrgBillingStatus,
  useCurrentOrganization,
  useUpdateCurrentOrganization,
  useVerificationStatus,
  useCurrentOrgStats,
  useCurrentOrgProfile,
} from '@/hooks';
import { useOrgMembers } from '@/hooks/useUsers';
import { useSupplierDashboardStats } from '@/hooks/useDashboard';
import { Link } from '@/i18n/routing';
import { ROUTES } from '@/constants/routes';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency } from '@/lib/utils';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { VerificationSheet } from '@/components/verification/VerificationSheet';
import { OrgLogoPicker } from '@/components/organization/OrgLogoPicker';
import { OrgProfileCard } from '@/components/organization/OrgProfileCard';
import { CurrencySelector } from '@/components/shared/CurrencySelector';
import { ProfileSkeleton } from '@/components/shared/skeletons';
import { CheckCircle2, Lock } from 'lucide-react';
import { toast } from '@/lib/toast';
import type { VerificationDocument } from '@/types/verification';

function OrganizationSettingsView() {
  const t = useTranslations('organization');
  const tSub = useTranslations('subscription');
  const tVerification = useTranslations('verification');
  const tCommon = useTranslations('common');
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const { data: billingStatus } = useOrgBillingStatus();
  const { data: verificationStatus } = useVerificationStatus();
  const { data: org, isPending: loadingOrg } = useCurrentOrganization();
  const { data: stats } = useCurrentOrgStats();
  const { data: orgMembers } = useOrgMembers({ limit: 100 });
  const updateMutation = useUpdateCurrentOrganization();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [website, setWebsite] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [initialLogoUrl, setInitialLogoUrl] = useState<string | null>(null);
  const [contactPerson, setContactPerson] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactUserId, setContactUserId] = useState('');
  const [discoveryScope, setDiscoveryScope] = useState<
    'CITY' | 'MUNICIPALITY' | 'STATE' | 'COUNTRY' | 'ANYWHERE'
  >('CITY');
  const [minOrderAmount, setMinOrderAmount] = useState('');
  const [activeTab, setActiveTab] = useState<'org' | 'contact' | 'location'>('org');
  const [verificationSheetOpen, setVerificationSheetOpen] = useState(false);
  const [errors, setErrors] = useState<
    Partial<Record<keyof OrganizationProfileInput, string>>
  >({});

  type OrgField = keyof OrganizationProfileInput;
  const setters: Record<OrgField, (v: string) => void> = {
    name: setName,
    email: setEmail,
    phone: setPhone,
    address: setAddress,
    city: setCity,
    municipality: setMunicipality,
    state: setState,
    country: setCountry,
    pinCode: setPinCode,
    website: setWebsite,
    logoUrl: () => undefined,
    contactPerson: setContactPerson,
    contactEmail: setContactEmail,
    contactPhone: setContactPhone,
    contactUserId: setContactUserId,
    discoveryScope: (v) =>
      setDiscoveryScope(v as NonNullable<OrganizationProfileInput['discoveryScope']>),
  };

  const setField = (field: OrgField, value: string) => {
    setters[field](value);
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const FIELD_TABS: Record<string, 'org' | 'contact' | 'location'> = {
    name: 'org', email: 'org', phone: 'org', website: 'org', discoveryScope: 'org',
    contactPerson: 'contact', contactEmail: 'contact', contactPhone: 'contact', contactUserId: 'contact',
    address: 'location', city: 'location', municipality: 'location', state: 'location', country: 'location', pinCode: 'location', logoUrl: 'location',
  };

  const validateAll = () => {
    const result = organizationProfileSchema.safeParse({
      name,
      email,
      phone,
      address,
      city,
      municipality,
      state,
      country,
      pinCode,
      website,
      logoUrl,
      contactPerson,
      contactEmail,
      contactPhone,
      contactUserId,
      discoveryScope,
    });
    const next: Partial<Record<OrgField, string>> = {};
    if (!result.success) {
      result.error.issues.forEach((issue) => {
        const key = issue.path[0] as OrgField;
        if (key && !next[key]) next[key] = issue.message;
      });
      // Switch to tab containing first error so user sees it (BUG-027)
      const firstKey = result.error.issues[0]?.path[0] as string | undefined;
      if (firstKey && FIELD_TABS[firstKey] && FIELD_TABS[firstKey] !== activeTab) {
        setActiveTab(FIELD_TABS[firstKey]);
      }
    }
    setErrors(next);
    return result.success;
  };

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (org) {
      setName(org.name || '');
      setEmail(org.email || '');
      setPhone(org.phone || '');
      setAddress(org.address || '');
      setCity(org.city || '');
      setMunicipality(org.municipality || '');
      setState(org.state || '');
      setCountry(org.country || '');
      setPinCode(org.pinCode || '');
      setWebsite(org.website || '');
      setLogoUrl(org.logoUrl || null);
      setInitialLogoUrl(org.logoUrl || null);
      setContactPerson(org.contactPerson || '');
      setContactEmail(org.contactEmail || '');
      setContactPhone(org.contactPhone || '');
      setContactUserId((org as unknown as { contactUserId?: string }).contactUserId || (org as unknown as { contactUser?: { id: string } }).contactUser?.id || '');
      if (org.discoveryScope) setDiscoveryScope(org.discoveryScope);
      setMinOrderAmount(org.minOrderAmount != null ? String(org.minOrderAmount) : '');
    }
  }, [org]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Auto-save logo immediately after upload (no manual Save needed).
  useEffect(() => {
    if (logoUrl && logoUrl !== initialLogoUrl) {
      updateMutation.mutate(
        { logoUrl },
        {
          onSuccess: () => {
            setInitialLogoUrl(logoUrl);
            queryClient.invalidateQueries({ queryKey: ['org', 'current'] });
          },
        },
      );
    }
  }, [logoUrl, initialLogoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  const subscription = billingStatus?.subscription ?? null;
  const justSubscribed = searchParams.get('subscriptionSuccess') === 'true';

  const organization = user?.organization;
  const isSupplier = organization?.type === 'SUPPLIER';
  const { data: supplierStats } = useSupplierDashboardStats(isSupplier);

  const documents = verificationStatus?.documents ?? [];
  const profileComplete = verificationStatus?.profileComplete ?? false;

  const steps: {
    key: string;
    label: string;
    complete: boolean;
    doc?: VerificationDocument;
  }[] = [
    { key: 'profile', label: tVerification('stepProfile'), complete: profileComplete },
    ...documents.map((doc) => ({
      key: doc.documentType,
      label: doc.label,
      complete:
        doc.numberProvided ||
        doc.uploaded ||
        !(doc.enabled && doc.requirement === 'REQUIRED'),
      doc,
    })),
  ];
  const firstIncomplete = steps.findIndex((s) => !s.complete);
  const currentStep = firstIncomplete === -1 ? steps.length : firstIncomplete;

  const dirty = useMemo(
    () =>
      name !== (org?.name ?? '') ||
      email !== (org?.email ?? '') ||
      phone !== (org?.phone ?? '') ||
      address !== (org?.address ?? '') ||
      city !== (org?.city ?? '') ||
      municipality !== (org?.municipality ?? '') ||
      state !== (org?.state ?? '') ||
      country !== (org?.country ?? '') ||
      pinCode !== (org?.pinCode ?? '') ||
      website !== (org?.website ?? '') ||
      logoUrl !== (org?.logoUrl ?? null) ||
      contactPerson !== (org?.contactPerson ?? '') ||
      contactEmail !== (org?.contactEmail ?? '') ||
      contactPhone !== (org?.contactPhone ?? '') ||
      contactUserId !== (((org as unknown as { contactUserId?: string } | null)?.contactUserId ?? (org as unknown as { contactUser?: { id: string } } | null)?.contactUser?.id) ?? '') ||
      discoveryScope !== (org?.discoveryScope ?? 'CITY') ||
      minOrderAmount !== (org?.minOrderAmount != null ? String(org.minOrderAmount) : ''),
    [minOrderAmount, name, email, phone, address, city, municipality, state, country, pinCode, website, logoUrl, contactPerson, contactEmail, contactPhone, contactUserId, discoveryScope, org],
  );

  const handleSave = () => {
    if (!validateAll()) {
      toast.error('Please fix the highlighted fields. Check all tabs for errors.');
      return;
    }
    const sanitize = (v: string) => (v === '' ? undefined : v);
    updateMutation.mutate(
      { name, email, phone, address, city, municipality, state, country, pinCode, website, logoUrl, contactPerson: sanitize(contactPerson), contactEmail: sanitize(contactEmail), contactPhone: sanitize(contactPhone), contactUserId: contactUserId || null, discoveryScope, ...(isSupplier ? { minOrderAmount: minOrderAmount.trim() === '' ? null : Math.max(0, Number(minOrderAmount) || 0) } : {}) },
      {
        onSuccess: () => {
          toast.success(tCommon('success'));
          queryClient.invalidateQueries({ queryKey: queryKeys.verification.status() });
        },
        onError: (error: Error) => {
          toast.error(error.message || 'Failed to update organization');
        },
      }
    );
  };

  if (!organization) {
    return (
      <PageContainer>
        <PageHeader
          title={t('profileTitle')}
          description={t('profileSubtitle')}
        />
        <p className="text-muted-foreground">{t('loadingOrganization')}</p>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {justSubscribed && subscription && (
        <div className="mb-6 flex items-start gap-3 rounded-card border border-success/30 bg-success/5 p-4">
          <CheckCircle2
            size={20}
            className="text-success flex-shrink-0 mt-0.5"
          />
          <div className="flex-1">
            <p className="text-sm font-semibold text-foreground">
              {tSub('successTitle')}
            </p>
            <p className="text-sm text-muted-foreground mt-0.5">
              {tSub('successMessage')}
            </p>
          </div>
          <Link href={ROUTES.BILLING_MANAGE}>
            <Button variant="outline" size="sm">
              {tSub('viewSubscription')}
            </Button>
          </Link>
        </div>
      )}

      <Card className="overflow-hidden">
        {/* ── Identity header ── */}
        <div className="px-6 py-5 flex flex-col sm:flex-row items-center gap-5">
          <OrgLogoPicker
            value={logoUrl}
            onChange={setLogoUrl}
            alt={name || organization.name}
          />
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <h1 className="text-2xl font-bold text-foreground truncate">
                {name || organization.name}
              </h1>
              {verificationStatus?.status === 'VERIFIED' && (
                <VerificationStatusBadge status="VERIFIED" />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-1.5">
              <span className="inline-flex items-center rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground">
                {getOrgTypeLabel(org?.type ?? '', t)}
              </span>
              {org?.createdAt && (
                <span className="text-sm text-muted-foreground">
                  {t('joined', {
                    date: new Date(org.createdAt).toLocaleDateString(undefined, {
                      month: 'long',
                      year: 'numeric',
                    }),
                  })}
                </span>
              )}
            </div>
          </div>
          {stats && (
            <div className="flex shrink-0 items-center gap-6">
              {isSupplier ? (
                <>
                  <div className="text-center sm:text-right">
                    <p className="text-xs text-muted-foreground">{t('performanceScore')}</p>
                    <p className="text-xl font-bold text-foreground">
                      {supplierStats?.performance?.performanceScore ?? '—'}
                    </p>
                  </div>
                  <div className="h-10 w-px bg-border" />
                  <div className="text-center sm:text-right">
                    <p className="text-xs text-muted-foreground">{t('fulfillmentRate')}</p>
                    <p className="text-xl font-bold text-foreground">
                      {supplierStats?.performance?.fulfillmentRate != null
                        ? `${supplierStats.performance.fulfillmentRate}%`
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
                      {formatCurrency(stats.totalSpent, stats.currency)}
                    </p>
                  </div>
                  <div className="h-10 w-px bg-border" />
                </>
              )}
              <div className="text-center sm:text-right">
                <p className="text-xs text-muted-foreground">
                  {stats.scope === 'RECEIVED' ? t('ordersReceived') : t('ordersPlaced')}
                </p>
                <p className="text-xl font-bold text-foreground">
                  {stats.orderCount}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ── Divider ── */}
        <div className="border-t border-border" />

        {/* ── Body: details (left) + verification (right) ── */}
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-border">
          {/* Details */}
          <div className="lg:col-span-2 flex flex-col">
            {loadingOrg ? (
              <div className="px-6 py-5">
                <p className="text-muted-foreground">{t('loadingOrganization')}</p>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-6 px-6 pt-3 border-b border-border overflow-x-auto">
                  {[
                    { key: 'org' as const, label: t('tabOrganization') },
                    { key: 'contact' as const, label: t('tabContact') },
                    { key: 'location' as const, label: t('tabLocation') },
                  ].map((tab) => (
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
                <div className="px-6 py-5 flex-1">
                  {activeTab === 'org' && (
                    <div className="space-y-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <FormInput
                          label={t('organizationNameLabel')}
                          placeholder="City Pharmacy Group"
                          value={name}
                          onChange={(e) => setField('name', e.target.value)}
                          onBlur={validateAll}
                          error={errors.name}
                          required
                        />
                        <FormInput
                          label={t('emailLabel')}
                          type="email"
                          placeholder="contact@organization.com"
                          value={email}
                          onChange={(e) => setField('email', e.target.value)}
                          onBlur={validateAll}
                          error={errors.email}
                          required
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <PhoneInput
                          label={t('phoneNumber')}
                          placeholder="+33 1 23 45 67 89"
                          value={phone}
                          onChange={(v) => setField('phone', v)}
                          onBlur={validateAll}
                          error={errors.phone}
                        />
                        <FormInput
                          label={t('websiteLabel')}
                          type="url"
                          placeholder="https://example.com"
                          value={website}
                          onChange={(e) => setField('website', e.target.value)}
                          onBlur={validateAll}
                          error={errors.website}
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {isSupplier && (
                          <FormSelect
                            label={t('discoveryScopeLabel')}
                            value={discoveryScope}
                            onChange={(v) => setField('discoveryScope', v)}
                            options={[
                              { value: 'CITY', label: t('discoveryScopeCity') },
                              { value: 'MUNICIPALITY', label: t('discoveryScopeMunicipality') },
                              { value: 'STATE', label: t('discoveryScopeState') },
                              { value: 'COUNTRY', label: t('discoveryScopeCountry') },
                              { value: 'ANYWHERE', label: t('discoveryScopeAnywhere') },
                            ]}
                          />
                        )}
                        <div className="flex flex-col gap-1.5">
                          <label className="text-sm font-medium text-foreground">{t('preferredCurrency')}</label>
                          <CurrencySelector />
                        </div>
                        {isSupplier && (
                          <div className="flex flex-col gap-1.5">
                            <FormInput
                              label={t('minOrderAmountLabel')}
                              type="number"
                              min={0}
                              step="0.01"
                              placeholder="0.00"
                              value={minOrderAmount}
                              onChange={(e) => setMinOrderAmount(e.target.value)}
                            />
                            <p className="text-xs text-muted-foreground">{t('minOrderAmountHint')}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  {activeTab === 'contact' && (
                    <div className="space-y-4">
                      {(() => {
                        const members = orgMembers ?? [];
                        const options = members.map((m) => ({ value: m.id, label: `${m.firstName} ${m.lastName} — ${m.email}` }));
                        return (
                          <SearchableSelect
                            label={t('contactPersonLabel')}
                            value={contactUserId}
                            onChange={(v) => setField('contactUserId', Array.isArray(v) ? v[0] ?? '' : v)}
                            options={options}
                            placeholder={options.length ? t('selectContactPerson') : t('noMembersAvailable')}
                            error={errors.contactUserId}
                            searchPlaceholder={tCommon('searchPlaceholder')}
                          />
                        );
                      })()}
                    </div>
                  )}
                  {activeTab === 'location' && (
                    <div className="space-y-6">
                      <GeoFields
                        country={country}
                        state={state}
                        city={city}
                        municipality={municipality}
                        pinCode={pinCode}
                        onCountryChange={(c) => {
                          setField('country', c);
                          setState('');
                          setCity('');
                          setMunicipality('');
                          setErrors((prev) => ({ ...prev, country: undefined }));
                        }}
                        onStateChange={(s) => {
                          setField('state', s);
                          setCity('');
                          setErrors((prev) => ({ ...prev, state: undefined }));
                        }}
                        onCityChange={(c) => setField('city', c)}
                        onMunicipalityChange={(m) => setField('municipality', m)}
                        onPinCodeChange={(p) => setField('pinCode', p)}
                        countryLabel={t('countryLabel')}
                        stateLabel="State / Region"
                        cityLabel={t('cityLabel')}
                        municipalityLabel={t('municipalityLabel')}
                        countryError={errors.country}
                        stateError={errors.state}
                        cityError={errors.city}
                        municipalityError={errors.municipality}
                        pinCodeError={errors.pinCode}
                      />
                      <FormTextarea
                        label={t('addressLabel')}
                        placeholder="123 Main Street"
                        value={address}
                        onChange={(e) => setField('address', e.target.value)}
                        onBlur={validateAll}
                        error={errors.address}
                        rows={3}
                        required
                      />
                    </div>
                  )}
                </div>
                <div className="px-6 py-4 border-t border-border flex justify-end">
                  <Button variant="primary" isLoading={updateMutation.isPending} disabled={!dirty} onClick={handleSave}>
                    {tCommon('saveChanges')}
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* Verification */}
          {verificationStatus && (
            <div className="lg:col-span-1 flex flex-col">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-foreground">
                  {tVerification('title')}
                </h2>
                <VerificationStatusBadge status={verificationStatus.status} />
              </div>

              {profileComplete ? (
                <>
                  <ol className="px-5 py-4 flex-1">
                    {steps.map((step, i) => (
                      <StepRow
                        key={step.key}
                        index={i}
                        current={currentStep}
                        label={step.label}
                        doc={step.doc}
                        t={tVerification}
                      />
                    ))}
                  </ol>

                  <div className="px-5 py-4 border-t border-border mt-auto">
                    <Button
                      fullWidth
                      size="lg"
                      onClick={() => setVerificationSheetOpen(true)}
                    >
                      {tVerification('manageVerification')}
                    </Button>
                  </div>
                </>
              ) : (
                <div className="px-5 py-8 text-center space-y-3 flex-1">
                  <div className="mx-auto w-12 h-12 rounded-full bg-warning/10 flex items-center justify-center">
                    <Lock size={22} className="text-warning" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {tVerification('profileRequiredTitle')}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {tVerification('profileRequiredMessage')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </Card>

      <VerificationSheet
        isOpen={verificationSheetOpen}
        onClose={() => setVerificationSheetOpen(false)}
        status={verificationStatus}
      />
    </PageContainer>
  );
}

function StepRow({
  index,
  current,
  label,
  doc,
  t,
}: {
  index: number;
  current: number;
  label: string;
  doc?: VerificationDocument;
  t: ReturnType<typeof useTranslations<'verification'>>;
}) {
  const isComplete = index < current;
  const isActive = index === current;

  const state = isComplete
    ? doc
      ? doc.reviewStatus
        ? <ReviewBadge status={doc.reviewStatus} t={t} />
        : <StatePill variant="success">{t('present')}</StatePill>
      : <StatePill variant="success">{t('complete')}</StatePill>
    : doc
      ? <StatePill variant="warning">{t('missing')}</StatePill>
      : <StatePill variant="warning">{t('incomplete')}</StatePill>;

  return (
    <li
      className={`flex items-center gap-3 py-2.5 ${index > 0 ? 'border-t border-border' : ''}`}
    >
      <StepNumber step={index} current={current} />
      <div className="flex-1 min-w-0">
        <p className={`text-sm truncate ${isActive ? 'font-semibold text-foreground' : 'font-medium text-foreground'}`}>
          {label}
        </p>
        {doc && (doc.documentNumber || (doc.uploaded && doc.fileName)) && (
          <p className="text-xs text-muted-foreground truncate">
            {doc.documentNumber ?? doc.fileName}
          </p>
        )}
      </div>
      {state}
    </li>
  );
}

function StatePill({
  variant,
  children,
}: {
  variant: 'success' | 'warning';
  children: React.ReactNode;
}) {
  const cls =
    variant === 'success'
      ? 'bg-success/10 text-success'
      : 'bg-warning/10 text-warning';
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {children}
    </span>
  );
}

function ReviewBadge({
  status,
  t,
}: {
  status: VerificationDocument['reviewStatus'];
  t: ReturnType<typeof useTranslations<'verification'>>;
}) {
  const map: Record<string, { label: string; cls: string }> = {
    APPROVED: { label: t('reviewAPPROVED'), cls: 'bg-success/10 text-success' },
    REJECTED: { label: t('reviewREJECTED'), cls: 'bg-destructive/10 text-destructive' },
    PENDING: { label: t('reviewPENDING'), cls: 'bg-warning/10 text-warning' },
  };
  const badge = status ? map[status] : null;
  if (!badge) return null;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${badge.cls}`}>
      {badge.label}
    </span>
  );
}

function getOrgTypeLabel(
  type: string | null | undefined,
  t: ReturnType<typeof useTranslations<'organization'>>,
): string {
  if (type === 'PHARMACY') return t('pharmacy');
  if (type === 'SUPPLIER') return t('supplier');
  return type || '—';
}

export default function OrganizationPage() {
  const t = useTranslations('organization');
  const { user, can } = useAuth();

  const organization = user?.organization;

  if (!organization) {
    return (
      <PageContainer>
        <PageHeader
          title={t('profileTitle')}
          description={t('profileSubtitle')}
        />
        <p className="text-muted-foreground">{t('loadingOrganization')}</p>
      </PageContainer>
    );
  }

  if (!can('settings.read')) {
    return (
      <PageContainer>
        <PageHeader
          title={t('profileTitle')}
          description={t('profileSubtitle')}
        />
        <MemberOrgView />
      </PageContainer>
    );
  }

  return <OrganizationSettingsView />;
}

function MemberOrgView() {
  const { data: profile, isLoading } = useCurrentOrgProfile();

  if (isLoading) {
    return (
      <Card>
        <ProfileSkeleton />
      </Card>
    );
  }

  return <OrgProfileCard profile={profile ?? null} />;
}
