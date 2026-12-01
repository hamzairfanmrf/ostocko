'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Copy, ShieldCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/shared/Button';
import { FormInput } from '@/components/shared/FormInput';
import { toast } from '@/lib/toast';

export interface TwoFactorChallenge {
  /** 'setup' = first sign-in, the admin must add the account to an app. */
  mode: 'setup' | 'code';
  secret?: string;
  otpauthUrl?: string;
}

interface StepProps {
  challenge: TwoFactorChallenge;
  isSubmitting: boolean;
  onSubmit: (code: string) => void;
  onBack: () => void;
}

/** Second step of sign-in: scan the QR code (first time) and enter a code. */
export function TwoFactorStep({ challenge, isSubmitting, onSubmit, onBack }: StepProps) {
  const t = useTranslations('auth.twoFactor');
  const [code, setCode] = useState('');
  const [qr, setQr] = useState<string | null>(null);
  const isSetup = challenge.mode === 'setup';

  useEffect(() => {
    let cancelled = false;
    if (challenge.otpauthUrl) {
      QRCode.toDataURL(challenge.otpauthUrl, { margin: 1, width: 200 })
        .then((url) => { if (!cancelled) setQr(url); })
        .catch(() => { if (!cancelled) setQr(null); });
    }
    return () => { cancelled = true; };
  }, [challenge.otpauthUrl]);

  const grouped = challenge.secret?.replace(/(.{4})/g, '$1 ').trim();

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground font-display text-2xl font-semibold tracking-tight">{isSetup ? t('setupTitle') : t('codeTitle')}</h1>
        <p className="text-sm text-muted-foreground">{isSetup ? t('setupSubtitle') : t('codeSubtitle')}</p>
      </div>

      {isSetup && (
        <ol className="space-y-4 text-sm text-foreground">
          <li>
            <p className="font-medium">1. {t('stepInstall')}</p>
            <p className="text-xs text-muted-foreground">{t('stepInstallHint')}</p>
          </li>
          <li>
            <p className="font-medium">2. {t('stepScan')}</p>
            <div className="mt-2 flex flex-wrap items-center gap-4">
              {qr ? (
                // eslint-disable-next-line @next/next/no-img-element -- generated data URL, not a remote image
                <img src={qr} alt={t('qrAlt')} width={160} height={160} className="rounded-lg border border-border bg-white p-1" />
              ) : (
                <div className="h-40 w-40 rounded-lg bg-muted animate-pulse" />
              )}
              {grouped && (
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">{t('manualKey')}</p>
                  <p className="font-mono text-xs break-all text-foreground mt-1">{grouped}</p>
                  <button
                    type="button"
                    className="mt-2 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    onClick={() => { void navigator.clipboard?.writeText(challenge.secret ?? '').then(() => toast.success(t('copied'))); }}
                  >
                    <Copy size={12} /> {t('copyKey')}
                  </button>
                </div>
              )}
            </div>
          </li>
          <li><p className="font-medium">3. {t('stepEnter')}</p></li>
        </ol>
      )}

      <form
        className="space-y-5"
        noValidate
        onSubmit={(e) => { e.preventDefault(); if (code.trim()) onSubmit(code.trim()); }}
      >
        <FormInput
          variant="subtle"
          label={t('codeLabel')}
          inputMode={isSetup ? 'numeric' : 'text'}
          autoComplete="one-time-code"
          autoFocus
          placeholder="123 456"
          leftIcon={<ShieldCheck size={16} />}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        {!isSetup && <p className="text-xs text-muted-foreground -mt-3">{t('recoveryHint')}</p>}
        <Button type="submit" fullWidth size="lg" isLoading={isSubmitting} disabled={!code.trim()}>
          {isSetup ? t('finishSetup') : t('verify')}
        </Button>
      </form>

      <div className="text-center">
        <button type="button" onClick={onBack} className="text-sm text-muted-foreground hover:underline">{t('back')}</button>
      </div>
    </div>
  );
}

/** Shown once, right after setup: the codes that replace a lost phone. */
export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const t = useTranslations('auth.twoFactor');
  const [saved, setSaved] = useState(false);
  const text = codes.join('\n');

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-foreground font-display text-2xl font-semibold tracking-tight">{t('recoveryTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('recoverySubtitle')}</p>
      </div>
      <ul className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-4 font-mono text-sm text-foreground">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <div className="flex gap-3">
        <Button variant="outline" size="sm" onClick={() => { void navigator.clipboard?.writeText(text).then(() => toast.success(t('copied'))); }}>{t('copyCodes')}</Button>
        <Button variant="outline" size="sm" onClick={download}>{t('downloadCodes')}</Button>
      </div>
      <label className="flex items-start gap-2 text-sm text-foreground">
        <input type="checkbox" className="rounded mt-0.5" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        {t('savedConfirm')}
      </label>
      <Button fullWidth size="lg" disabled={!saved} onClick={onDone}>{t('continue')}</Button>
    </div>
  );
}
