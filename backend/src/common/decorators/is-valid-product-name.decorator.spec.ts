import {
  IsValidProductName,
  IsValidProductNameConstraint,
  PRODUCT_NAME_ERROR_MESSAGE,
  isValidProductName,
} from './is-valid-product-name.decorator';

describe('isValidProductName', () => {
  it.each([
    'Paracetamol 500mg',
    'Amoxicillin 250mg Capsules',
    'Vitamin C 1000mg',
    'Sérum physiologique 0,9%',
    'Aspirine 100mg - Boîte de 30',
    'Insuline glargine 100 UI/ml',
    'Hydrocortisone (crème 1%)',
  ])('accepts a real product name: %s', (name) => {
    expect(isValidProductName(name)).toBe(true);
  });

  it.each([
    '......sdddad....',
    'sdddad.....',
    '.....',
    'aaaaaaa',
    'qqqqqq',
    '7777777',
    'ab...cd',
    'test .',
    '.',
    '..',
    'a',
    'ss',
    '12345',
    'c,v;b:',
  ])('rejects garbage input: %s', (name) => {
    expect(isValidProductName(name)).toBe(false);
  });

  it('rejects non-string values', () => {
    expect(isValidProductName(123)).toBe(false);
    expect(isValidProductName(null)).toBe(false);
    expect(isValidProductName(undefined)).toBe(false);
  });

  it('trims surrounding whitespace', () => {
    expect(isValidProductName('  Paracetamol 500mg  ')).toBe(true);
    expect(isValidProductName('  aaaa  ')).toBe(false);
  });
});

describe('IsValidProductName', () => {
  it('is a decorator function', () => {
    expect(typeof IsValidProductName).toBe('function');
  });

  it('constraint rejects garbage and exposes the shared error message', () => {
    const constraint = new IsValidProductNameConstraint();
    expect(constraint.validate('Paracetamol 500mg')).toBe(true);
    expect(constraint.validate('...sdddad...')).toBe(false);
    expect(constraint.defaultMessage()).toBe(PRODUCT_NAME_ERROR_MESSAGE);
  });
});
