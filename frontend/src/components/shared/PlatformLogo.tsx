'use client';

import Image from 'next/image';
import { Link } from '@/i18n/routing';
import { useTheme } from 'next-themes';
import { usePublicBranding } from '@/hooks/usePublicBranding';
import {
  PUBLIC_LOGO_FULL_DARK,
  PUBLIC_LOGO_FULL_LIGHT,
  PUBLIC_LOGO_ICON_DARK,
  PUBLIC_LOGO_ICON_LIGHT,
} from '@/constants/assets';
import { toAbsoluteUrl } from '@/lib/url';

type Variant = 'primary' | 'subtle' | 'glass' | 'transparent';

type LogoTheme = 'light' | 'dark';
type LogoDisplay = 'full' | 'icon';

interface PlatformLogoProps {
  /** Container size in Tailwind (e.g. 7, 8) or pixel value. Default 32px (w-8 h-8). */
  size?: number;
  /** SVG icon size */
  iconSize?: number;
  /** Show platform name next to icon */
  showText?: boolean;
  /** Tailwind classes for the text */
  textClassName?: string;
  /** Tailwind classes for the icon container */
  containerClassName?: string;
  /** Visual variant for the icon container */
  variant?: Variant;
  /** If set, logo is wrapped in a Link */
  href?: string | null;
  /** Override branding logoUrl (pass null to force fallback). If undefined, uses fetched branding. */
  logoUrl?: string | null;
  logoLightUrl?: string | null;
  logoDarkUrl?: string | null;
  logoIconUrl?: string | null;
  logoIconDarkUrl?: string | null;
  /** Background theme: picks light/dark variant. 'auto' follows next-themes (resolvedTheme). Default 'auto'. Fixed dark surfaces (sidebar, auth gradient) should use 'dark'. */
  theme?: LogoTheme | 'auto';
  /** When true, final public fallback when no branding exists always uses light asset. Default false = theme-aware. */
  alwaysLightFallback?: boolean;
  /** When true, final public fallback always uses dark asset (light text for dark bg). Takes precedence over alwaysLightFallback. Used for sidebar/auth where fallback must stay dark. */
  alwaysDarkFallback?: boolean;
  /** Whether to show icon/mark instead of full logo. Default 'full'. */
  display?: LogoDisplay;
  /** Override platform name. If undefined, uses fetched branding. */
  platformName?: string;
  /** Extra wrapper class */
  className?: string;
  /** Whether to use Next Image unoptimized for external URLs */
  unoptimized?: boolean;
}

const variantClasses: Record<Variant, string> = {
  primary: 'bg-primary text-white',
  subtle: 'bg-primary-subtle text-primary',
  glass: 'bg-white/15 backdrop-blur border border-white/10 text-white',
  transparent: 'bg-transparent text-current',
};

function LogoIcon({ size, className }: { size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" className={className}>
      <path d="M10 2L3 6v8l7 4 7-4V6L10 2z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M10 2v12M3 6l7 4 7-4" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

function resolveLogo(
  branding: {
    logoUrl?: string | null;
    logoLightUrl?: string | null;
    logoDarkUrl?: string | null;
    logoIconUrl?: string | null;
    logoIconDarkUrl?: string | null;
  } | null | undefined,
  overrides: Partial<PlatformLogoProps>,
  theme: LogoTheme,
  display: LogoDisplay,
  alwaysLightFallback = false,
  alwaysDarkFallback = false,
): string | null {
  const hasOverride = (k: keyof PlatformLogoProps) => overrides[k] !== undefined;
  // Unique dark surfaces (sidebar/auth): fallback always dark (light text) even when no dark branding, else theme-aware
  const publicFullFallback = alwaysDarkFallback
    ? PUBLIC_LOGO_FULL_DARK
    : alwaysLightFallback
      ? PUBLIC_LOGO_FULL_LIGHT
      : theme === 'dark'
        ? PUBLIC_LOGO_FULL_DARK
        : PUBLIC_LOGO_FULL_LIGHT;
  const publicIconFallback = alwaysDarkFallback
    ? PUBLIC_LOGO_ICON_DARK
    : alwaysLightFallback
      ? PUBLIC_LOGO_ICON_LIGHT
      : theme === 'dark'
        ? PUBLIC_LOGO_ICON_DARK
        : PUBLIC_LOGO_ICON_LIGHT;
  if (display === 'icon') {
    if (theme === 'dark') {
      if (hasOverride('logoIconDarkUrl')) return overrides.logoIconDarkUrl ?? publicIconFallback;
      if (alwaysDarkFallback) {
        // Strict dark: dark icon > dark full > legacy > public dark (skip light variants)
        return branding?.logoIconDarkUrl ?? branding?.logoDarkUrl ?? branding?.logoUrl ?? publicIconFallback;
      }
      const primary = branding?.logoIconDarkUrl ?? branding?.logoDarkUrl ?? branding?.logoIconUrl ?? branding?.logoLightUrl ?? branding?.logoUrl;
      return primary ?? publicIconFallback;
    }
    if (hasOverride('logoIconUrl')) return overrides.logoIconUrl ?? publicIconFallback;
    return branding?.logoIconUrl ?? branding?.logoLightUrl ?? branding?.logoUrl ?? publicIconFallback;
  }
  if (theme === 'dark') {
    if (hasOverride('logoDarkUrl')) return overrides.logoDarkUrl ?? publicFullFallback;
    if (alwaysDarkFallback) {
      return branding?.logoDarkUrl ?? branding?.logoUrl ?? publicFullFallback;
    }
    const primary = branding?.logoDarkUrl ?? branding?.logoLightUrl ?? branding?.logoUrl;
    return primary ?? publicFullFallback;
  }
  if (hasOverride('logoLightUrl')) return overrides.logoLightUrl ?? publicFullFallback;
  if (hasOverride('logoUrl')) return overrides.logoUrl ?? publicFullFallback;
  return branding?.logoLightUrl ?? branding?.logoUrl ?? publicFullFallback;
}

export function PlatformLogo({
  size = 32,
  iconSize = 16,
  showText = true,
  textClassName = 'text-[15px] font-bold tracking-tight text-foreground',
  containerClassName,
  variant = 'primary',
  href = '/',
  logoUrl: logoUrlProp,
  logoLightUrl: logoLightUrlProp,
  logoDarkUrl: logoDarkUrlProp,
  logoIconUrl: logoIconUrlProp,
  logoIconDarkUrl: logoIconDarkUrlProp,
  theme = 'auto',
  alwaysLightFallback = false,
  alwaysDarkFallback = false,
  display = 'full',
  platformName: platformNameProp,
  className,
  unoptimized = true,
}: PlatformLogoProps) {
  const { data: branding } = usePublicBranding();
  const { resolvedTheme } = useTheme();
  const effectiveTheme: LogoTheme = theme === 'auto' ? (resolvedTheme === 'dark' ? 'dark' : 'light') : theme;

  const effectiveLogoUrl = resolveLogo(
    branding,
    {
      logoUrl: logoUrlProp,
      logoLightUrl: logoLightUrlProp,
      logoDarkUrl: logoDarkUrlProp,
      logoIconUrl: logoIconUrlProp,
      logoIconDarkUrl: logoIconDarkUrlProp,
    },
    effectiveTheme,
    display,
    alwaysLightFallback,
    alwaysDarkFallback,
  );
  const effectivePlatformName = platformNameProp ?? branding?.platformName ?? 'Platform';
  const logoSrc = toAbsoluteUrl(effectiveLogoUrl ?? null);

  if (logoSrc) {
    // Icon/mark mode: square, used for collapsed sidebar / mobile
    if (display === 'icon') {
      const logoImg = (
        <Image
          src={logoSrc}
          alt={effectivePlatformName}
          width={size}
          height={size}
          className="h-full w-full object-contain"
          style={{ width: size, height: size }}
          unoptimized={unoptimized}
          priority={false}
        />
      );
      const wrapperClass = `flex items-center justify-center shrink-0 overflow-hidden bg-transparent border-0 ${className ?? ''}`.trim();
      const wrapperStyle = { width: size, height: size } as const;
      if (href === null) {
        return (
          <div className={wrapperClass} style={wrapperStyle}>
            {logoImg}
          </div>
        );
      }
      return (
        <Link href={href} className={`${wrapperClass} hover:opacity-90 transition-opacity`} style={wrapperStyle}>
          {logoImg}
        </Link>
      );
    }

    // Full-width logo mode: horizontal banner (object-contain) without square container
    const logoImg = (
      <Image
        src={logoSrc}
        alt={effectivePlatformName}
        width={Math.round(size * 6)}
        height={size}
        className="h-full w-auto max-w-full object-contain"
        style={{ height: size, width: 'auto', maxWidth: 220 }}
        unoptimized={unoptimized}
        priority={false}
      />
    );
    const wrapperClass = `flex items-center shrink-0 overflow-hidden bg-transparent border-0 ${className ?? ''}`.trim();
    const wrapperStyle = { height: size } as const;
    if (href === null) {
      return (
        <div className={wrapperClass} style={wrapperStyle}>
          {logoImg}
        </div>
      );
    }
    return (
      <Link href={href} className={`${wrapperClass} hover:opacity-90 transition-opacity`} style={wrapperStyle}>
        {logoImg}
      </Link>
    );
  }

  // Fallback — no logo uploaded: show icon in variant container
  const containerSizeClasses = `w-8 h-8`;
  const containerStyle = size !== 32 ? { width: size, height: size } : undefined;
  const variantClass = variantClasses[variant] ?? variantClasses.primary;
  const combinedContainerClass = `rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${variantClass} ${containerClassName ?? ''} ${containerSizeClasses}`.trim();
  const icon = <LogoIcon size={iconSize} className={variant === 'primary' || variant === 'glass' ? 'text-white' : 'text-current'} />;

  const content = (
    <div className={`flex items-center gap-2.5 ${className ?? ''}`}>
      <div className={combinedContainerClass} style={containerStyle}>
        {icon}
      </div>
      {showText && <span className={textClassName}>{effectivePlatformName}</span>}
    </div>
  );

  if (href === null) return content;
  return (
    <Link href={href} className="flex items-center gap-2.5 shrink-0">
      <div className={combinedContainerClass} style={containerStyle}>
        {icon}
      </div>
      {showText && <span className={textClassName}>{effectivePlatformName}</span>}
    </Link>
  );
}

/** Server-friendly variant that does not use hooks — pass branding explicitly */
export function PlatformLogoServer({
  logoUrl,
  logoLightUrl,
  logoDarkUrl,
  logoIconUrl,
  logoIconDarkUrl,
  platformName,
  size = 32,
  iconSize = 16,
  showText = true,
  textClassName = 'text-[15px] font-bold tracking-tight text-foreground',
  containerClassName,
  variant = 'primary',
  href = '/',
  className,
  theme = 'light',
  display = 'full',
}: Omit<PlatformLogoProps, 'logoUrl' | 'platformName' | 'theme' | 'display'> & {
  logoUrl: string | null;
  logoLightUrl?: string | null;
  logoDarkUrl?: string | null;
  logoIconUrl?: string | null;
  logoIconDarkUrl?: string | null;
  platformName: string;
  theme?: LogoTheme;
  display?: LogoDisplay;
}) {
  const branding = { logoUrl, logoLightUrl, logoDarkUrl, logoIconUrl, logoIconDarkUrl };
  const overrides: Partial<PlatformLogoProps> = {};
  const logoSrc = toAbsoluteUrl(resolveLogo(branding, overrides, theme, display));

  if (logoSrc) {
    if (display === 'icon') {
      const logoImg = (
        <Image src={logoSrc} alt={platformName} width={size} height={size} className="h-full w-full object-contain" style={{ width: size, height: size }} unoptimized />
      );
      const wrapperClass = `flex items-center justify-center shrink-0 overflow-hidden bg-transparent border-0 ${className ?? ''}`.trim();
      const wrapperStyle = { width: size, height: size } as const;
      if (href === null) return <div className={wrapperClass} style={wrapperStyle}>{logoImg}</div>;
      return <Link href={href} className={`${wrapperClass} hover:opacity-90 transition-opacity`} style={wrapperStyle}>{logoImg}</Link>;
    }
    const logoImg = (
      <Image src={logoSrc} alt={platformName} width={Math.round(size * 6)} height={size} className="h-full w-auto max-w-full object-contain" style={{ height: size, width: 'auto', maxWidth: 220 }} unoptimized />
    );
    const wrapperClass = `flex items-center shrink-0 overflow-hidden bg-transparent border-0 ${className ?? ''}`.trim();
    const wrapperStyle = { height: size } as const;
    const inner = logoImg;
    if (href === null) return <div className={wrapperClass} style={wrapperStyle}>{inner}</div>;
    return <Link href={href} className={`${wrapperClass} hover:opacity-90 transition-opacity`} style={wrapperStyle}>{inner}</Link>;
  }

  const variantClass = variantClasses[variant] ?? variantClasses.primary;
  const combinedContainerClass = `rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${variantClass} ${containerClassName ?? ''} w-8 h-8`.trim();
  const containerStyle = size !== 32 ? { width: size, height: size } : undefined;
  const icon = <LogoIcon size={iconSize} className={variant === 'primary' || variant === 'glass' ? 'text-white' : 'text-current'} />;
  const inner = (
    <>
      <div className={combinedContainerClass} style={containerStyle}>
        {icon}
      </div>
      {showText && <span className={textClassName}>{platformName}</span>}
    </>
  );

  if (href === null) return <div className={`flex items-center gap-2.5 ${className ?? ''}`}>{inner}</div>;
  return (
    <Link href={href} className={`flex items-center gap-2.5 shrink-0 ${className ?? ''}`}>
      {inner}
    </Link>
  );
}
