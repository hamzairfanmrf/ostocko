'use client';

import { useRouter } from '@/i18n/routing';
import { useAuth } from '@/lib/auth';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/shared/Button';
import { ROUTES } from '@/constants/routes';

export default function SuspendedPage() {
  const t = useTranslations('suspended');
  const router = useRouter();
  const { logout } = useAuth();

  const handleSignOut = async () => {
    await logout();
    router.replace(ROUTES.PORTAL_LOGIN);
  };

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-foreground font-display text-2xl font-semibold tracking-tight">
          {t('title')}
        </h1>
        <p className="text-base text-muted-foreground">{t('message')}</p>
      </div>

      <Button
        type="button"
        onClick={handleSignOut}
        fullWidth
        size="lg"
      >
        {t('signOut')}
      </Button>
    </div>
  );
}
