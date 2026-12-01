import {
  base32Decode,
  base32Encode,
  generateTotpSecret,
  totpCode,
  totpStep,
  totpUri,
  verifyTotp,
} from './totp';

// RFC 6238 appendix B test secret ("12345678901234567890"), SHA-1.
const RFC_SECRET = base32Encode(Buffer.from('12345678901234567890'));

describe('totp', () => {
  it('round-trips base32', () => {
    expect(RFC_SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Decode(RFC_SECRET).toString()).toBe('12345678901234567890');
    expect(base32Decode('gezd gnbv-gy3t qojq').toString()).toBe('1234567890');
  });

  it('matches the RFC 6238 test vectors (6 digits)', () => {
    // RFC lists 8-digit values; the 6-digit code is their last six digits.
    expect(totpCode(RFC_SECRET, totpStep(59_000))).toBe('287082');
    expect(totpCode(RFC_SECRET, totpStep(1111111109_000))).toBe('081804');
    expect(totpCode(RFC_SECRET, totpStep(1234567890_000))).toBe('005924');
    expect(totpCode(RFC_SECRET, totpStep(2000000000_000))).toBe('279037');
  });

  it('accepts the current code and one step of clock drift', () => {
    const now = 1_800_000_000_000;
    const step = totpStep(now);
    expect(verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step), { now })).toBe(
      step,
    );
    expect(
      verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 1), { now }),
    ).toBe(step - 1);
    expect(
      verifyTotp(RFC_SECRET, totpCode(RFC_SECRET, step - 2), { now }),
    ).toBeNull();
  });

  it('rejects wrong, malformed and replayed codes', () => {
    const now = 1_800_000_000_000;
    const step = totpStep(now);
    const code = totpCode(RFC_SECRET, step);
    expect(verifyTotp(RFC_SECRET, '000000', { now })).toBeNull();
    expect(verifyTotp(RFC_SECRET, '12345', { now })).toBeNull();
    expect(verifyTotp(RFC_SECRET, 'abcdef', { now })).toBeNull();
    expect(
      verifyTotp(RFC_SECRET, code, { now, lastUsedStep: step }),
    ).toBeNull();
  });

  it('generates distinct 160-bit secrets and a scannable URI', () => {
    const a = generateTotpSecret();
    expect(a).toMatch(/^[A-Z2-7]{32}$/);
    expect(generateTotpSecret()).not.toBe(a);
    const uri = totpUri(a, 'admin@example.com', 'Ostocko');
    expect(uri).toContain('otpauth://totp/Ostocko%3Aadmin%40example.com?');
    expect(uri).toContain(`secret=${a}`);
    expect(uri).toContain('issuer=Ostocko');
  });
});
