'use client';

import * as Popover from '@radix-ui/react-popover';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { usePublicOrgProfile } from '@/hooks';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import { VerificationStatusBadge } from '@/components/verification/VerificationStatusBadge';
import { getOrgTypeLabel } from '@/lib/org-type';
import { useFormatters } from '@/hooks/useFormatters';
import { ROUTES } from '@/constants/routes';

interface OrgIdentityPopoverProps {
  orgId?: string | null;
  name?: string | null;
  href?: string;
  children: React.ReactNode;
}

const CLOSE_DELAY = 250;

/**
 * Org identity that shows a minimal profile popover on hover/focus and opens
 * the full organization profile page on click. Pass `href` to override the
 * navigation target (e.g. the admin organization detail page). Renders
 * children as plain text when no orgId is known (e.g. external suppliers that
 * are not platform organizations).
 */
export function OrgIdentityPopover({
  orgId,
  name,
  href,
  children,
}: OrgIdentityPopoverProps) {
  const t = useTranslations('organization');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hovered = useRef(false);
  const { data, isPending, isError } = usePublicOrgProfile(
    orgId ?? undefined,
    open,
  );
  const { formatCurrency, formatNumber } = useFormatters();

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
    };
  }, []);

  if (!orgId) {
    return <>{children}</>;
  }

  const cancelClose = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => {
      if (!hovered.current) setOpen(false);
    }, CLOSE_DELAY);
  };

  const handleNavigate = () => {
    setOpen(false);
    router.push(href ?? ROUTES.ORGANIZATION_PROFILE(orgId));
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen} modal={false}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline-flex max-w-full items-center gap-1 rounded text-left underline underline-offset-2"
          onClick={(e) => {
            e.preventDefault();
            handleNavigate();
          }}
          onMouseEnter={() => {
            hovered.current = true;
            cancelClose();
            setOpen(true);
          }}
          onMouseLeave={() => {
            hovered.current = false;
            scheduleClose();
          }}
          onFocus={() => {
            hovered.current = true;
            cancelClose();
            setOpen(true);
          }}
          onBlur={() => {
            hovered.current = false;
            cancelClose();
            setOpen(false);
          }}
        >
          {children}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          onMouseEnter={() => {
            hovered.current = true;
            cancelClose();
          }}
          onMouseLeave={() => {
            hovered.current = false;
            scheduleClose();
          }}
          className="z-50 w-80 rounded-card border border-border bg-card p-0 shadow-lg"
        >
          {isPending && (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-10">
              <Loader2 size={18} className="animate-spin text-muted-foreground" />
              <span className="text-sm text-muted-foreground">
                {name || t('loadingOrganization')}
              </span>
            </div>
          )}

          {isError && (
            <div className="px-6 py-10 text-center">
              <p className="text-sm text-muted-foreground">{t('profileLoadError')}</p>
            </div>
          )}

          {data && (
            <div>
              <div className="flex items-start gap-3 p-4">
                <OrgAvatar name={data.name} logoUrl={data.logoUrl} size={48} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {data.name}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                      {getOrgTypeLabel(data.type, t)}
                    </span>
                    <VerificationStatusBadge
                      status={data.verification?.status ?? null}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-px border-t border-border bg-border">
                <div className="bg-card p-3">
                  <p className="text-xs text-muted-foreground">{t('ordersReceived')}</p>
                  <p className="mt-0.5 text-lg font-semibold text-foreground">
                    {data.restricted ? '—' : formatNumber(data.stats.orderCount)}
                  </p>
                </div>
                <div className="bg-card p-3">
                  <p className="text-xs text-muted-foreground">{t('totalSpent')}</p>
                  <p className="mt-0.5 truncate text-lg font-semibold text-foreground">
                    {data.restricted ? '—' : formatCurrency(data.stats.totalSpent, data.stats.currency)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}