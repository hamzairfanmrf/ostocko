import mjml2html from 'mjml';
import type { Brand } from './brand';

/** A single label/value row rendered in the email's summary table. */
export interface Fact {
  label: string;
  value: string;
}

/** Structured content for one email, rendered into the shared base layout. */
export interface EmailContent {
  /** Short hidden preview text shown by inbox clients next to the subject. */
  preheader?: string;
  /** Bold headline at the top of the content card. */
  heading: string;
  /** Intro paragraphs (each entry becomes its own paragraph). */
  paragraphs: string[];
  /** Optional key/value summary block (e.g. RFQ number, deadline). */
  facts?: Fact[];
  /** Optional primary call-to-action button. */
  cta?: { label: string; url: string };
  /** Optional muted note shown beneath the CTA. */
  footerNote?: string;
}

const FONT =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function factsMjml(brand: Brand, facts: Fact[]): string {
  const rows = facts
    .map(
      (f) => `
        <tr>
          <td style="padding:12px 16px;border-bottom:1px solid #E5E7EB;color:${brand.muted};font-size:14px;width:35%;vertical-align:top;background-color:#F9FAFB;">
            ${escapeHtml(f.label)}
          </td>
          <td style="padding:12px 16px;border-bottom:1px solid #E5E7EB;color:#111827;font-size:14px;font-weight:600;vertical-align:top;">
            ${escapeHtml(f.value)}
          </td>
        </tr>`,
    )
    .join('');

  return `
    <mj-table padding="0" cellpadding="0" cellspacing="0" css-class="facts">
      ${rows}
    </mj-table>`;
}

/**
 * Compile structured {@link EmailContent} into a responsive, email-client-safe
 * HTML document plus a plain-text fallback. The MJML shell is intentionally
 * minimal: a brand header bar, a single white content card, an optional CTA and
 * a muted footer.
 */
export function renderEmail(
  brand: Brand,
  content: EmailContent,
): { html: string; text: string } {
  const paragraphs = content.paragraphs
    .map(
      (p) =>
        `<mj-text padding="0 0 12px 0" font-size="15px" line-height="24px" color="#374151">${p}</mj-text>`,
    )
    .join('');

  const facts =
    content.facts && content.facts.length > 0
      ? factsMjml(brand, content.facts)
      : '';

  const cta = content.cta
    ? `<mj-button padding="0" background-color="${brand.color}" color="#ffffff" border-radius="6px" font-weight="600" font-size="15px" inner-padding="13px 28px" align="left" href="${content.cta.url}">${content.cta.label}</mj-button>`
    : '';

  const footerNote = content.footerNote
    ? `<mj-text padding="16px 0 0 0" font-size="13px" line-height="20px" color="${brand.muted}">${content.footerNote}</mj-text>`
    : '';

  const preheader = content.preheader
    ? `<mj-raw><div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(
        content.preheader,
      )}</div></mj-raw>`
    : '';

  const headerContent = brand.logoUrl
    ? `<mj-image src="${brand.logoUrl}" alt="${escapeHtml(brand.productName)}" width="150px" align="left" padding="0 0 24px 0" />`
    : `<mj-text align="left" padding="0 0 24px 0" font-size="22px" font-weight="700" color="${brand.color}" letter-spacing="0.3px">${escapeHtml(brand.productName)}</mj-text>`;

  const mjml = `
  <mjml>
    <mj-head>
      <mj-attributes>
        <mj-all font-family="${FONT}" />
      </mj-attributes>
      <mj-style>
        .facts table { width:100%; border:1px solid #E5E7EB; border-bottom:none; border-collapse: separate; border-spacing: 0; border-radius: 8px; overflow: hidden; }
        .facts td:first-child { border-right: 1px solid #E5E7EB; }
        a { color:${brand.color}; }
      </mj-style>
    </mj-head>
    <mj-body background-color="#F3F4F6">
      ${preheader}
      <mj-spacer height="40px" />
      <mj-section background-color="#ffffff" border-radius="12px" padding="40px" border="1px solid #E5E7EB">
        <mj-column>
          ${headerContent}
          <mj-divider border-width="1px" border-color="#F3F4F6" padding="0 0 24px 0" />
          
          <mj-text padding="0 0 16px 0" font-size="22px" font-weight="700" color="#111827" line-height="30px">
            ${escapeHtml(content.heading)}
          </mj-text>
          ${paragraphs}
          ${facts ? `<mj-spacer height="12px" />${facts}<mj-spacer height="24px" />` : '<mj-spacer height="8px" />'}
          ${cta}
          ${footerNote}
          
          <mj-divider border-width="1px" border-color="#F3F4F6" padding="32px 0 24px 0" />
          <mj-text align="left" font-size="13px" line-height="20px" color="${brand.muted}" padding="0">
            ${escapeHtml(brand.companyLine)}<br/>
            Need help? <a href="mailto:${brand.supportEmail}">${brand.supportEmail}</a>
          </mj-text>
        </mj-column>
      </mj-section>
      <mj-spacer height="40px" />
    </mj-body>
  </mjml>`;

  // mjml v4 is synchronous; the bundled types lean toward the async v5 surface,
  // so narrow the result explicitly.
  const { html } = mjml2html(mjml, { validationLevel: 'soft' }) as unknown as {
    html: string;
  };

  return { html, text: buildText(brand, content) };
}

/** Derive a readable plain-text alternative from the same structured content. */
function buildText(brand: Brand, content: EmailContent): string {
  const lines: string[] = [content.heading, ''];
  lines.push(...content.paragraphs.map(stripTags));
  if (content.facts?.length) {
    lines.push('');
    for (const f of content.facts) lines.push(`${f.label}: ${f.value}`);
  }
  if (content.cta) {
    lines.push('', `${content.cta.label}: ${content.cta.url}`);
  }
  if (content.footerNote) {
    lines.push('', stripTags(content.footerNote));
  }
  lines.push('', '—', brand.companyLine, `Support: ${brand.supportEmail}`);
  return lines.join('\n');
}

function stripTags(value: string): string {
  return value.replace(/<[^>]+>/g, '').trim();
}
