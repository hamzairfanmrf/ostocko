'use client';

import { useState, useCallback } from 'react';
import { Globe, Mail, Users, X, AlertTriangle, ChevronRight } from 'lucide-react';
import { PageContainer } from '@/components/shared/PageContainer';
import { PageHeader } from '@/components/shared/PageHeader';
import { FormInput } from '@/components/shared/FormInput';
import { FormTextarea } from '@/components/shared/FormTextarea';
import { PhoneInput } from '@/components/shared/PhoneInput';
import { Button } from '@/components/shared/Button';
import { usePlatformSettings, useUpdatePlatformSettings, type PlatformSettingsEntity } from '@/hooks';
import { useTranslations } from 'next-intl';
import { appInfoSchema } from '@/schemas/settings';
import { LogoSheet } from '@/components/platform/LogoSheet';
import { BrandingSheet } from '@/components/platform/BrandingSheet';
import { MailSheet } from '@/components/platform/MailSheet';
import { PrivacyPolicySheet, TermsOfServiceSheet } from '@/components/platform/LegalSheets';
import { SocialLinksSheet } from '@/components/platform/SocialLinksSheet';


// ── Helpers ──────────────────────────────────────────────────────────────────

function fieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !(key in out)) out[key] = issue.message;
  }
  return out;
}

// ── Toggle ──────────────────────────────────────────────────────────────────

function Toggle({
  id, checked, onChange, disabled = false,
}: {
  id: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean;
}) {
  return (
    <button id={id} type="button" role="switch" aria-checked={checked} disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 ${checked ? 'bg-primary' : 'bg-muted'} ${disabled ? 'cursor-not-allowed opacity-50' : ''}`}>
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
    </button>
  );
}

// ── ToggleRow ────────────────────────────────────────────────────────────────

function ToggleRow({
  id, label, description, checked, onChange, danger = false,
}: {
  id: string; label: string; description: string; checked: boolean; onChange: (v: boolean) => void; danger?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="flex-1 min-w-0">
        <label htmlFor={id} className={`text-sm font-medium cursor-pointer ${danger ? 'text-destructive' : 'text-foreground'}`}>{label}</label>
        <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
      </div>
      <Toggle id={id} checked={checked} onChange={onChange} />
    </div>
  );
}

// ── SectionRow ───────────────────────────────────────────────────────────────

function SectionRow({
  label,
  description,
  badge,
  onClick,
}: {
  label: string; description: string; badge?: string; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full flex items-center gap-4 px-4 py-3.5 rounded-input border border-border bg-card hover:bg-muted transition-colors text-left group"
    >
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
      </div>
      {badge && (
        <span className="mr-2 inline-flex items-center rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-semibold text-warning">{badge}</span>
      )}
      <ChevronRight size={16} className="text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
    </button>
  );
}

// ── AccessSheet ──────────────────────────────────────────────────────────────

function AccessSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();
  const updateSettingsMutation = useUpdatePlatformSettings();

  const [localEdits, setLocalEdits] = useState<Partial<PlatformSettingsEntity>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const settings = fetchedSettings ? { ...fetchedSettings, ...localEdits } : null;

  const patch = useCallback((p: Partial<PlatformSettingsEntity>) => {
    setLocalEdits((prev) => ({ ...prev, ...p }));
    const key = Object.keys(p)[0];
    if (key && key in errors) {
      setErrors((prev) => { const n = { ...prev }; delete n[key]; return n; });
    }
  }, [errors]);

  const handleSave = () => {
    if (!settings) return;
    const { accessSchema } = require('@/schemas/settings');
    const result = accessSchema.safeParse({
      maxUsersPerOrganization: settings.maxUsersPerOrganization,
      allowSelfRegistration: settings.allowSelfRegistration,
      requireEmailVerification: settings.requireEmailVerification,
    });
    if (!result.success) {
      setErrors(fieldErrors(result.error.issues));
      return;
    }
    setErrors({});
    updateSettingsMutation.mutate(settings, {
      onSuccess: () => { setLocalEdits({}); onClose(); },
    });
  };

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[480px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">Access &amp; Limits</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>
        {loading || !settings ? (
          <div className="flex-1 flex items-center justify-center"><p className="text-muted-foreground">{t('loadingSettings')}</p></div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Quotas</p>
                <FormInput label={t('maxUsersPerOrganizationLabel')} type="number" leftIcon={<Users size={15} />}
                  value={settings.maxUsersPerOrganization?.toString() || '100'}
                  error={errors.maxUsersPerOrganization}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ maxUsersPerOrganization: parseInt(e.target.value) || 100 })} />
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Registration</p>
                <div className="divide-y divide-border">
                  <ToggleRow id="allowSelfRegistration" label={t('allowSelfRegistrationLabel')} description={t('allowSelfRegistrationDesc')}
                    checked={!!settings.allowSelfRegistration} onChange={(v) => patch({ allowSelfRegistration: v })} />
                  <ToggleRow id="requireEmailVerification" label={t('requireEmailVerificationLabel')} description={t('requireEmailVerificationDesc')}
                    checked={!!settings.requireEmailVerification} onChange={(v) => patch({ requireEmailVerification: v })} />
                </div>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end gap-3">
              <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
              <Button isLoading={updateSettingsMutation.isPending} onClick={handleSave}>{tCommon('saveChanges')}</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── SystemSheet ──────────────────────────────────────────────────────────────

function SystemSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();
  const updateSettingsMutation = useUpdatePlatformSettings();

  const [localEdits, setLocalEdits] = useState<Partial<PlatformSettingsEntity>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const settings = fetchedSettings ? { ...fetchedSettings, ...localEdits } : null;

  const patch = useCallback((p: Partial<PlatformSettingsEntity>) => {
    setLocalEdits((prev) => ({ ...prev, ...p }));
    const key = Object.keys(p)[0];
    if (key && key in errors) {
      setErrors((prev) => { const n = { ...prev }; delete n[key]; return n; });
    }
  }, [errors]);

  const handleSave = () => {
    if (!settings) return;
    const { systemSchema } = require('@/schemas/settings');
    const result = systemSchema.safeParse({
      enableAuditLogging: settings.enableAuditLogging,
      maintenanceMode: settings.maintenanceMode,
      maintenanceMessage: settings.maintenanceMessage,
    });
    if (!result.success) {
      setErrors(fieldErrors(result.error.issues));
      return;
    }
    setErrors({});
    updateSettingsMutation.mutate(settings, {
      onSuccess: () => { setLocalEdits({}); onClose(); },
    });
  };

  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative ml-auto h-full w-[480px] bg-card shadow-2xl flex flex-col max-w-full">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border shrink-0">
          <h2 className="text-sm font-semibold text-foreground">System &amp; Security</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-md hover:bg-muted text-muted-foreground">
            <X size={15} />
          </button>
        </div>
        {loading || !settings ? (
          <div className="flex-1 flex items-center justify-center"><p className="text-muted-foreground">{t('loadingSettings')}</p></div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Logging &amp; Compliance</p>
                <div className="divide-y divide-border">
                  <ToggleRow id="enableAuditLogging" label={t('enableAuditLoggingLabel')} description={t('enableAuditLoggingDesc')}
                    checked={!!settings.enableAuditLogging} onChange={(v) => patch({ enableAuditLogging: v })} />
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Maintenance</p>
                <div className="divide-y divide-border">
                  <ToggleRow id="maintenanceMode" label={t('maintenanceModeLabel')} description={t('maintenanceModeDesc')}
                    checked={!!settings.maintenanceMode} onChange={(v) => patch({ maintenanceMode: v })} danger />
                </div>
                {settings.maintenanceMode && (
                  <div className="mt-4 space-y-3">
                    <div className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/5 p-3">
                      <AlertTriangle size={15} className="text-warning shrink-0 mt-0.5" />
                      <p className="text-xs text-muted-foreground">Maintenance mode blocks all user logins. Disable it once maintenance is complete.</p>
                    </div>
                    <FormTextarea
                      label={t('maintenanceMessageLabel')}
                      rows={3}
                      value={settings.maintenanceMessage || ''}
                      error={errors.maintenanceMessage}
                      onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => patch({ maintenanceMessage: e.target.value })}
                      placeholder={t('maintenanceMessagePlaceholder')}
                    />
                  </div>
                )}
              </div>
            </div>
            <div className="px-6 py-4 border-t border-border shrink-0 flex justify-end gap-3">
              <Button variant="outline" onClick={onClose}>{tCommon('cancel')}</Button>
              <Button isLoading={updateSettingsMutation.isPending} onClick={handleSave}>{tCommon('saveChanges')}</Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminPlatformPage() {
  const t = useTranslations('admin');
  const tCommon = useTranslations('common');
  const { data: fetchedSettings, isLoading: loading } = usePlatformSettings();
  const updateSettingsMutation = useUpdatePlatformSettings();

  const [localEdits, setLocalEdits] = useState<Partial<PlatformSettingsEntity>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [logoSheetOpen, setLogoSheetOpen] = useState(false);
  const [accessSheetOpen, setAccessSheetOpen] = useState(false);
  const [systemSheetOpen, setSystemSheetOpen] = useState(false);
  const [brandingSheetOpen, setBrandingSheetOpen] = useState(false);
  const [mailSheetOpen, setMailSheetOpen] = useState(false);
  const [privacySheetOpen, setPrivacySheetOpen] = useState(false);
  const [termsSheetOpen, setTermsSheetOpen] = useState(false);
  const [socialSheetOpen, setSocialSheetOpen] = useState(false);

  const settings = fetchedSettings ? { ...fetchedSettings, ...localEdits } : null;

  const patch = useCallback((p: Partial<PlatformSettingsEntity>) => {
    setLocalEdits((prev) => ({ ...prev, ...p }));
    const key = Object.keys(p)[0];
    if (key && key in errors) {
      setErrors((prev) => { const n = { ...prev }; delete n[key]; return n; });
    }
  }, [errors]);

  const handleSave = () => {
    if (!settings) return;
    const appInfo = {
      platformName: settings.platformName,
      supportEmail: settings.supportEmail,
      platformUrl: settings.platformUrl,
      supportPhone: settings.supportPhone,
    };
    const result = appInfoSchema.safeParse(appInfo);
    if (!result.success) {
      setErrors(fieldErrors(result.error.issues));
      return;
    }
    setErrors({});
    updateSettingsMutation.mutate(settings, {
      onSuccess: () => setLocalEdits({}),
    });
  };



  if (loading || !settings) {
    return (
      <PageContainer>
        <PageHeader title={t('platform')} description="Configure your platform settings" />
        <div className="flex items-center justify-center py-12">
          <p className="text-muted-foreground">{t('loadingSettings')}</p>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader title={t('platform')} description="Configure your platform settings" />

      <div className="bg-card rounded-card overflow-hidden">
        <div className="px-6 py-5">
          <h1 className="text-xl font-bold text-foreground truncate">{settings.platformName || 'Platform Settings'}</h1>
          <div className="flex flex-wrap items-center gap-3 mt-1.5">
            {settings.supportEmail && (
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Mail size={13} />{settings.supportEmail}
              </span>
            )}
            {settings.platformUrl && (
              <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Globe size={13} />{settings.platformUrl}
              </span>
            )}
          </div>
        </div>

        <div className="border-t border-border" />

        {/* ── App Info fields ── */}
        <div className="px-6 py-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormInput label={t('platformNameLabel')} placeholder="My Platform" value={settings.platformName}
              error={errors.platformName}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ platformName: e.target.value })} />
            <FormInput label={t('supportEmailLabel')} type="email" leftIcon={<Mail size={15} />}
              placeholder="support@platform.com" value={settings.supportEmail}
              error={errors.supportEmail}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ supportEmail: e.target.value })} />
            <FormInput label={t('platformUrlLabel')} type="url" leftIcon={<Globe size={15} />}
              placeholder="https://platform.com" value={settings.platformUrl}
              error={errors.platformUrl}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => patch({ platformUrl: e.target.value })} />
            <PhoneInput label="Support Phone"
              placeholder="+1 800 000 0000" value={settings.supportPhone || ''}
              error={errors.supportPhone}
              onChange={(v: string) => patch({ supportPhone: v })} />
          </div>
        </div>

        <div className="border-t border-border" />

        {/* ── Configuration sections ── */}
        <div className="px-6 py-5 space-y-3">
          <SectionRow label="Logos" description="Light / dark full logos and compact icon for small devices"
            onClick={() => setLogoSheetOpen(true)} />
          <SectionRow label="Branding &amp; SEO" description="Favicon, Open Graph, and search engine metadata"
            onClick={() => setBrandingSheetOpen(true)} />
          <SectionRow label="Email Delivery" description="Sender address and display name for outgoing emails"
            onClick={() => setMailSheetOpen(true)} />
          <SectionRow label="Access &amp; Limits" description="Registration, quotas, and user limits"
            onClick={() => setAccessSheetOpen(true)} />
          <SectionRow label="System &amp; Security" description="Audit logging and maintenance mode"
            badge={settings.maintenanceMode ? 'Maintenance' : undefined}
            onClick={() => setSystemSheetOpen(true)} />
          <SectionRow label="Privacy Policy" description="Public privacy policy shown at /legal/privacy"
            badge={settings.privacyPolicy ? undefined : 'Empty'}
            onClick={() => setPrivacySheetOpen(true)} />
          <SectionRow label="Terms of Service" description="Public terms shown at /legal/terms"
            badge={settings.termsOfService ? undefined : 'Empty'}
            onClick={() => setTermsSheetOpen(true)} />
          <SectionRow
            label="Social Links"
            description="Instagram, Facebook, X/Twitter, LinkedIn shown in footer"
            badge={
              !settings.socialInstagramUrl && !settings.socialFacebookUrl && !settings.socialTwitterUrl && !settings.socialLinkedinUrl
                ? 'Empty'
                : undefined
            }
            onClick={() => setSocialSheetOpen(true)}
          />
        </div>

        {/* ── Footer ── */}
        <div className="px-6 py-4 border-t border-border flex justify-end">
          <Button variant="primary" isLoading={updateSettingsMutation.isPending} onClick={handleSave}>
            {tCommon('saveChanges')}
          </Button>
        </div>
      </div>

      <LogoSheet isOpen={logoSheetOpen} onClose={() => setLogoSheetOpen(false)} />
      <BrandingSheet isOpen={brandingSheetOpen} onClose={() => setBrandingSheetOpen(false)} />
      <MailSheet isOpen={mailSheetOpen} onClose={() => setMailSheetOpen(false)} />
      <AccessSheet isOpen={accessSheetOpen} onClose={() => setAccessSheetOpen(false)} />
      <SystemSheet isOpen={systemSheetOpen} onClose={() => setSystemSheetOpen(false)} />
      <PrivacyPolicySheet isOpen={privacySheetOpen} onClose={() => setPrivacySheetOpen(false)} />
      <TermsOfServiceSheet isOpen={termsSheetOpen} onClose={() => setTermsSheetOpen(false)} />
      <SocialLinksSheet isOpen={socialSheetOpen} onClose={() => setSocialSheetOpen(false)} />
    </PageContainer>
  );
}
