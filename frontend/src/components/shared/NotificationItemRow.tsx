'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, Check, CheckCheck, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { OrgAvatar } from '@/components/shared/OrgAvatar';
import type { NotificationItem } from '@/hooks/useNotifications';
import { CATEGORY_BADGE_BG, getCategoryStyle } from '@/lib/notificationCategories';
import { cn } from '@/lib/utils';

interface NotificationItemRowProps {
  notification: NotificationItem;
  onMarkRead?: (id: string) => void;
  onClick?: () => void;
  compact?: boolean;
  flat?: boolean;
  isMarking?: boolean;
}

export function NotificationItemRow({
  notification,
  onMarkRead,
  onClick,
  compact = false,
  flat = false,
  isMarking = false,
}: NotificationItemRowProps) {
  const t = useTranslations('notifications');
  const [now, setNow] = useState(() => Date.now());
  const { icon: CategoryIcon, color, subtle } = getCategoryStyle(
    notification.category,
  );
  const isUnread = !notification.isRead;
  const isUrgent = notification.data?.rfqType === 'URGENT';

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const actorOrgName = notification.data?.actorOrgName;
  const actorOrgLogo = notification.data?.actorOrgLogo as string | null | undefined;
  const performerName =
    typeof actorOrgName === 'string' && actorOrgName.trim()
      ? actorOrgName.trim()
      : null;

  const diff = now - new Date(notification.createdAt).getTime();
  const mins = Math.floor(diff / 60000);
  const timeLabel =
    mins < 1
      ? t('timeAgoJustNow')
      : mins < 60
        ? t('timeAgoMinutes', { count: mins })
        : Math.floor(mins / 60) < 24
          ? t('timeAgoHours', { count: Math.floor(mins / 60) })
          : t('timeAgoDays', { count: Math.floor(mins / 1440) });

  const avatarSize = compact ? 36 : 44;
  const badgeSize = compact ? 16 : 18;
  const badgeIconSize = compact ? 8 : 10;

  const rowClass = flat
    ? cn(
        'flex items-stretch gap-3 px-4 py-3 transition-colors cursor-pointer border-b last:border-b-0 border-border',
        isUnread ? 'bg-accent' : 'bg-transparent',
      )
    : cn(
        'flex items-stretch gap-3 rounded-card border border-border p-4 transition-colors',
        isUnread ? 'bg-accent' : 'bg-card',
        onClick && 'cursor-pointer',
      );

  const avatarEl = performerName ? (
    <OrgAvatar
      name={performerName}
      logoUrl={actorOrgLogo ?? null}
      size={avatarSize}
      preview={false}
      className="border border-border"
    />
  ) : (
    <span
      className="relative flex items-center justify-center rounded-full border border-border overflow-hidden"
      style={{ width: avatarSize, height: avatarSize, backgroundColor: subtle }}
      aria-hidden
    >
      <CategoryIcon
        size={Math.round(avatarSize * 0.55)}
        fill="currentColor"
        style={{ color }}
      />
    </span>
  );

  return (
    <div className={rowClass} onClick={onClick} aria-label={notification.title}>
      <div className="flex items-center flex-shrink-0">
        <div className="relative">{avatarEl}
          <span
            className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full border-2 border-card"
            style={{ width: badgeSize, height: badgeSize, backgroundColor: isUrgent ? 'var(--color-destructive)' : CATEGORY_BADGE_BG }}
            aria-hidden
          >
            {isUrgent ? (
              <AlertTriangle size={badgeIconSize} className="text-white" />
            ) : (
              <CategoryIcon size={badgeIconSize} fill="currentColor" style={{ color }} />
            )}
          </span>
        </div>
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-center">
        <p
          className={cn(
            'text-sm',
            compact && 'truncate',
            isUnread ? 'font-semibold' : 'font-normal',
            isUrgent ? 'text-destructive' : 'text-foreground',
          )}
        >
          {notification.title}
        </p>
        <p
          className={cn(
            'text-sm text-muted-foreground mt-0.5',
            compact && 'truncate',
          )}
        >
          {notification.message}
        </p>
      </div>

      <div className="flex flex-col items-end justify-between flex-shrink-0 gap-1.5 pl-2">
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          {timeLabel}
        </span>
        {!compact &&
          (isUnread ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!isMarking) onMarkRead?.(notification.id);
              }}
              disabled={isMarking}
              className="inline-flex items-center gap-1 rounded-sm border border-border-strong px-2 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isMarking ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <CheckCheck size={12} />
              )}
              {isMarking ? t('loading') : t('markAsRead')}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Check size={12} />
              {t('read')}
            </span>
          ))}
      </div>
    </div>
  );
}
