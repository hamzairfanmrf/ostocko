import {
  IsNotPastExpiryDate,
  IsNotPastExpiryDateConstraint,
  EXPIRY_DATE_ERROR_MESSAGE,
  isNotPastExpiryDate,
  todayDateString,
} from './is-not-past-expiry-date.decorator';

function shiftDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe('isNotPastExpiryDate', () => {
  const today = todayDateString();

  it('accepts today and any future date', () => {
    expect(isNotPastExpiryDate(today)).toBe(true);
    expect(isNotPastExpiryDate(shiftDays(today, 1))).toBe(true);
    expect(isNotPastExpiryDate(shiftDays(today, 365))).toBe(true);
    expect(isNotPastExpiryDate('2028-03-15')).toBe(true);
  });

  it('rejects any date strictly before today', () => {
    expect(isNotPastExpiryDate(shiftDays(today, -1))).toBe(false);
    expect(isNotPastExpiryDate('2010-01-01')).toBe(false);
    expect(isNotPastExpiryDate('2020-12-31')).toBe(false);
  });

  it('accepts empty / non-string values (left to @IsOptional)', () => {
    expect(isNotPastExpiryDate('')).toBe(true);
    expect(isNotPastExpiryDate(undefined)).toBe(true);
    expect(isNotPastExpiryDate(null)).toBe(true);
  });

  it('ignores time-of-day noise and compares at day granularity', () => {
    expect(isNotPastExpiryDate(`${today}T23:59:59.999Z`)).toBe(true);
    const yesterday = shiftDays(today, -1);
    expect(isNotPastExpiryDate(`${yesterday}T00:00:00.000Z`)).toBe(false);
  });
});

describe('todayDateString', () => {
  it('returns a yyyy-MM-dd string', () => {
    expect(todayDateString()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('IsNotPastExpiryDate', () => {
  it('is a decorator function', () => {
    expect(typeof IsNotPastExpiryDate).toBe('function');
  });

  it('constraint rejects past dates and exposes the shared error message', () => {
    const constraint = new IsNotPastExpiryDateConstraint();
    expect(constraint.validate(todayDateString())).toBe(true);
    expect(constraint.validate('2010-01-01')).toBe(false);
    expect(constraint.defaultMessage()).toBe(EXPIRY_DATE_ERROR_MESSAGE);
  });
});
