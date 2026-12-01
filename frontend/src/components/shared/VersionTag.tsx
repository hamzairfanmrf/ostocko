import { cn } from '@/lib/utils';

interface VersionTagProps {
  version?: number | string | null;
  compact?: boolean;
  showLabel?: boolean;
  className?: string;
}

function formatVersion(version?: number | string | null) {
  const numeric = Number(version);

  if (!Number.isFinite(numeric) || numeric <= 0) {
    return '\u2014';
  }

  return numeric.toString().padStart(2, '0');
}

export function VersionTag({
  version,
  compact = false,
  showLabel = false,
  className,
}: VersionTagProps) {
  const label = formatVersion(version);

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-full border border-border bg-muted tabular-nums',
        compact
          ? 'min-w-10 px-2.5 py-1 text-[11px] leading-none font-medium text-muted-foreground'
          : 'gap-1.5 px-3 py-1.5 text-xs font-medium text-foreground',
        className
      )}
    >
      {showLabel && label !== '\u2014' ? (
        <>
          <span className="text-muted-foreground">Revision</span>
          <span>{label}</span>
        </>
      ) : (
        label
      )}
    </span>
  );
}
