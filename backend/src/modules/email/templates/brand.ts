import type { ConfigService } from '@nestjs/config';

/**
 * Visual + contact identity applied to every outbound email. Values are
 * resolved from configuration once (see {@link brandFromConfig}) and threaded
 * through the MJML layout so templates stay pure and theming lives in one place.
 */
export interface Brand {
  /** Product wordmark shown in the header and footer. */
  productName: string;
  /** Primary brand colour (header bar, buttons, links). */
  color: string;
  /** Slightly darker brand colour used for hover/accent surfaces. */
  accent: string;
  /** Muted text colour for secondary copy and the footer. */
  muted: string;
  /** Support mailbox surfaced in the footer. */
  supportEmail: string;
  /** Public app base URL used to build absolute links. */
  appUrl: string;
  /** Legal / postal line shown in the footer. */
  companyLine: string;
  /** Optional public URL to the company logo image. */
  logoUrl?: string;
}

export const defaultBrand: Brand = {
  productName: 'Pharma Procurement Platform',
  color: '#0F766E',
  accent: '#0B5A54',
  muted: '#6B7280',
  supportEmail: 'support@pharma-platform.com',
  appUrl: 'http://localhost:3000',
  companyLine: 'Pharma Procurement Platform · Streamlining pharmacy sourcing',
  logoUrl: 'http://localhost:3000/logo.png', // Default local logo path
};

/** Build a {@link Brand} from configuration, falling back to sane defaults. */
export function brandFromConfig(config: ConfigService): Brand {
  const appUrl = config.get<string>('APP_URL') ?? defaultBrand.appUrl;
  return {
    productName:
      config.get<string>('EMAIL_BRAND_NAME') ?? defaultBrand.productName,
    color: config.get<string>('EMAIL_BRAND_COLOR') ?? defaultBrand.color,
    accent: config.get<string>('EMAIL_BRAND_ACCENT') ?? defaultBrand.accent,
    muted: defaultBrand.muted,
    supportEmail:
      config.get<string>('EMAIL_SUPPORT') ?? defaultBrand.supportEmail,
    appUrl,
    companyLine:
      config.get<string>('EMAIL_COMPANY_LINE') ?? defaultBrand.companyLine,
    logoUrl: config.get<string>('EMAIL_LOGO_URL') ?? `${appUrl}/logo.png`,
  };
}
