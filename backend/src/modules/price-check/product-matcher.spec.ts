import {
  confidenceOf,
  matchScore,
  MATCH_THRESHOLD,
  searchKey,
  signature,
} from './product-matcher';

const score = (a: string, b: string) => matchScore(signature(a), signature(b));

describe('product-matcher signature', () => {
  it('extracts strength, pack and form from a French order line', () => {
    expect(signature('DOLIPRANE 1G CP B/8')).toEqual({
      tokens: ['doliprane'],
      strengths: ['1000mg'],
      pack: 8,
      form: 'tablet',
    });
  });

  it('normalises units and accents', () => {
    const sig = signature('Amoxicilline 0,5 g gélules boîte de 12');
    expect(sig.strengths).toEqual(['500mg']);
    expect(sig.pack).toBe(12);
    expect(sig.form).toBe('capsule');
    expect(sig.tokens).toEqual(['amoxicilline']);
  });

  it('keeps every strength of a combination product', () => {
    expect(signature('AUGMENTIN 500mg/125mg').strengths).toEqual([
      '125mg',
      '500mg',
    ]);
  });

  it('reads "30 cp" and "x30" pack notations', () => {
    expect(signature('Lexomil 6 mg 30 cp').pack).toBe(30);
    expect(signature('Lexomil 6mg x30').pack).toBe(30);
  });

  it('gives a search key from the leading word', () => {
    expect(searchKey(signature('Doliprane 500mg'))).toBe('doliprane');
    expect(searchKey(signature('500 mg'))).toBeNull();
  });
});

describe('product-matcher matchScore', () => {
  it('matches the same product written two ways', () => {
    const s = score(
      'DOLIPRANE 1G CP B/8',
      'Doliprane 1000 mg comprimé boîte de 8',
    );
    expect(s).toBeGreaterThanOrEqual(0.85);
    expect(confidenceOf(s)).toBe('HIGH');
  });

  it('never matches a different strength', () => {
    expect(score('Doliprane 500mg cp', 'Doliprane 1000mg cp')).toBe(0);
  });

  it('never matches a different pack size', () => {
    expect(score('Doliprane 1g B/8', 'Doliprane 1g B/16')).toBe(0);
  });

  it('never matches a different brand', () => {
    expect(score('Doliprane 1g', 'Dafalgan 1g')).toBe(0);
  });

  it('tolerates one typo in a long name', () => {
    expect(
      score('Amoxiciline 500mg gel', 'Amoxicilline 500 mg gélule'),
    ).toBeGreaterThanOrEqual(MATCH_THRESHOLD);
  });

  it('scores a product with extra active ingredient lower', () => {
    const plain = score('Doliprane 500mg', 'Doliprane 500mg');
    const codeine = score('Doliprane 500mg', 'Doliprane Codeine 500mg');
    expect(codeine).toBeLessThan(plain);
  });

  it('penalises a different dosage form', () => {
    expect(score('Clamoxyl 500mg sirop', 'Clamoxyl 500mg gélule')).toBeLessThan(
      score('Clamoxyl 500mg sirop', 'Clamoxyl 500mg sirop'),
    );
  });

  it('is medium confidence when only one side states the strength', () => {
    const s = score('Doliprane', 'Doliprane 1000mg');
    expect(confidenceOf(s)).not.toBe('HIGH');
  });

  it('returns 0 for names with nothing comparable', () => {
    expect(score('500 mg', 'Doliprane 500mg')).toBe(0);
  });
});
