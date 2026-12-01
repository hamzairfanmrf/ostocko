import { defaultBrand } from './brand';
import {
  procurementClosedEmail,
  profileReminderEmail,
  quotationDigestEmail,
  rfqExpiringEmail,
  rfqInvitationEmail,
  supplierAwardedEmail,
  supplierDeclinedEmail,
  verificationEmail,
  welcomeEmail,
} from './index';

describe('email templates', () => {
  const brand = { ...defaultBrand, appUrl: 'https://app.test' };

  it('renders a full HTML document with the brand wordmark', () => {
    const { html } = verificationEmail(
      brand,
      'https://app.test/verify?token=x',
    );
    expect(html).toContain('<!doctype html>');
    expect(html).toContain(brand.productName);
    expect(html).toContain('https://app.test/verify?token=x');
  });

  it('rfq invitation includes the RFQ number, actor and a link', () => {
    const email = rfqInvitationEmail(brand, {
      rfqId: 'rfq1',
      rfqNumber: 'RFQ-2026-00125',
      rfqTitle: 'Antibiotics',
      actorOrgName: 'City Pharmacy',
      deadline: new Date('2026-07-01'),
    });
    expect(email.subject).toContain('RFQ-2026-00125');
    expect(email.html).toContain('City Pharmacy');
    expect(email.html).toContain('https://app.test/app/procurement/rfq1');
    expect(email.text).toContain('RFQ-2026-00125');
  });

  it('supplier declined / awarded / closed / expiring render distinct subjects', () => {
    const data = { rfqNumber: 'RFQ-1', actorOrgName: 'Org' };
    expect(supplierDeclinedEmail(brand, data).subject).toContain('declined');
    expect(supplierAwardedEmail(brand, data).subject).toContain('awarded');
    expect(procurementClosedEmail(brand, data).subject).toContain('closed');
    expect(rfqExpiringEmail(brand, data).subject).toContain('approaching');
  });

  it('quotation digest summarises a single RFQ', () => {
    const email = quotationDigestEmail(brand, [
      { rfqId: 'r1', rfqNumber: 'RFQ-1', count: 1 },
    ]);
    expect(email.subject).toContain('New quotation received');
    expect(email.html).toContain('https://app.test/app/procurement/r1');
  });

  it('quotation digest aggregates totals across multiple RFQs', () => {
    const email = quotationDigestEmail(brand, [
      { rfqId: 'r1', rfqNumber: 'RFQ-1', count: 3 },
      { rfqId: 'r2', rfqNumber: 'RFQ-2', count: 1 },
    ]);
    expect(email.subject).toContain('4 new quotations received');
    expect(email.html).toContain('3 new quotations');
    expect(email.html).toContain('1 new quotation');
  });

  it('profile reminder includes the org name and a settings link', () => {
    const email = profileReminderEmail(brand, {
      orgName: 'City Pharmacy',
    });
    expect(email.subject).toContain('City Pharmacy');
    expect(email.subject).toContain('profile');
    expect(email.html).toContain('City Pharmacy');
    expect(email.html).toContain('https://app.test/app/organization');
    expect(email.text).toContain('City Pharmacy');
  });

  it('welcome email points to the dashboard when no verification is required', () => {
    const email = welcomeEmail(brand, { orgName: 'City Pharmacy' });
    expect(email.html).toContain('Go to dashboard');
    expect(email.html).toContain('https://app.test/app/dashboard');
    expect(email.html).not.toContain('Verify email');
  });

  it('welcome email carries the verification link when verification is required', () => {
    const email = welcomeEmail(brand, {
      orgName: 'City Pharmacy',
      verificationUrl: 'https://app.test/verify-email?token=abc',
    });
    expect(email.html).toContain('Verify email');
    expect(email.html).toContain('https://app.test/verify-email?token=abc');
    expect(email.html).not.toContain('https://app.test/app/dashboard');
  });
});
