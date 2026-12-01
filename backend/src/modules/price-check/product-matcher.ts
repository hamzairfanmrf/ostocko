/**
 * Product-name matching for price checks.
 *
 * A pharmacy's order line ("DOLIPRANE 1G CP B/8") has to be paired with
 * supplier catalog entries written differently ("Doliprane 1000 mg comprimé
 * boîte de 8"). There is no shared product code in the data, so matching is
 * done on the name: brand/molecule words, strength, pack size and form.
 *
 * The rules are deliberately conservative — a wrong match shows a pharmacist
 * a saving that does not exist:
 *  - different strength            → never a match
 *  - different pack size           → never a match (box prices not comparable)
 *  - the leading word must agree   → "Doliprane" never matches "Dafalgan"
 */

export interface ProductSignature {
  /** Significant name words (brand / molecule), accent-free, lower-case. */
  tokens: string[];
  /** Normalised strengths, sorted — e.g. ["125mg", "500mg"]. */
  strengths: string[];
  /** Units per pack when the name states it. */
  pack: number | null;
  /** Canonical dosage form when recognised. */
  form: string | null;
}

export type MatchConfidence = 'HIGH' | 'MEDIUM';

export const MATCH_THRESHOLD = 0.6;
export const HIGH_CONFIDENCE_THRESHOLD = 0.85;

const FORM_SYNONYMS: Record<string, string[]> = {
  tablet: [
    'cp',
    'cps',
    'comp',
    'comprime',
    'comprimes',
    'tab',
    'tabs',
    'tablet',
    'tablets',
    'cpr',
  ],
  capsule: [
    'gel',
    'gels',
    'gelule',
    'gelules',
    'caps',
    'capsule',
    'capsules',
    'gle',
  ],
  syrup: ['sirop', 'syrup', 'sp'],
  suspension: ['susp', 'suspension'],
  injection: [
    'inj',
    'injectable',
    'injection',
    'amp',
    'ampoule',
    'ampoules',
    'vial',
    'flacon',
  ],
  sachet: ['sachet', 'sachets', 'sach'],
  suppository: ['suppo', 'suppositoire', 'suppositoires', 'suppository'],
  cream: ['creme', 'cream', 'pommade', 'ointment', 'pde'],
  drops: ['gouttes', 'gtt', 'drops', 'collyre'],
  solution: ['sol', 'solution', 'solute'],
  spray: ['spray', 'aerosol'],
  powder: ['poudre', 'powder', 'pdr'],
};

const FORM_BY_WORD = new Map<string, string>();
for (const [form, words] of Object.entries(FORM_SYNONYMS)) {
  for (const w of words) FORM_BY_WORD.set(w, form);
}

const STOP_WORDS = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'et',
  'en',
  'pour',
  'par',
  'avec',
  'sans',
  'the',
  'of',
  'and',
  'for',
  'with',
  'boite',
  'bte',
  'bt',
  'box',
  'pack',
  'unite',
  'unites',
  'units',
  'dose',
  'doses',
  'adulte',
  'adultes',
  'enfant',
  'enfants',
]);

const UNIT = '(mcg|µg|ug|mg|kg|g|ml|cl|l|ui|iu|mui|%)';
const STRENGTH_RE = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*${UNIT}(?![a-z])`, 'g');
const PACK_WORDS = [...FORM_BY_WORD.keys()].join('|');
const PACK_RES = [
  // "B/30", "BT 30", "boite de 30", "box of 30"
  /\b(?:b|bt|bte|boite|box|pack)\s*(?:\/|de|of)?\s*(\d{1,4})\b/,
  // "30 cp", "30 gelules"
  new RegExp(`\\b(\\d{1,4})\\s*(?:${PACK_WORDS})\\b`),
  // "x30", "x 30"
  /\bx\s*(\d{1,4})\b/,
];

function normalize(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/µ/g, 'u')
    .replace(/[^a-z0-9.,/%+ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeStrength(value: string, unit: string): string {
  let n = Number(value.replace(',', '.'));
  let u = unit;
  if (u === 'g') [n, u] = [n * 1000, 'mg'];
  else if (u === 'kg') [n, u] = [n * 1_000_000, 'mg'];
  else if (u === 'ug' || u === 'µg') u = 'mcg';
  else if (u === 'l') [n, u] = [n * 1000, 'ml'];
  else if (u === 'cl') [n, u] = [n * 10, 'ml'];
  else if (u === 'iu') u = 'ui';
  // Trim float noise: 0.5 g → 500 mg, not 500.00000001.
  return `${Math.round(n * 1000) / 1000}${u}`;
}

export function signature(name: string): ProductSignature {
  let text = normalize(name);

  const strengths: string[] = [];
  text = text.replace(STRENGTH_RE, (_m, value: string, unit: string) => {
    strengths.push(normalizeStrength(value, unit));
    return ' ';
  });

  let pack: number | null = null;
  for (const re of PACK_RES) {
    const m = text.match(re);
    if (m) {
      const n = Number(m[1]);
      if (n > 0) {
        pack = n;
        // Drop the count but keep the form word ("30 cp" → "cp").
        text = text.replace(m[0], m[0].replace(m[1], ' '));
        break;
      }
    }
  }

  let form: string | null = null;
  const tokens: string[] = [];
  for (const word of text.split(/[ /+,.]+/)) {
    if (!word) continue;
    const asForm = FORM_BY_WORD.get(word);
    if (asForm) {
      form ??= asForm;
      continue;
    }
    if (word.length < 2 || STOP_WORDS.has(word)) continue;
    if (/^\d+$/.test(word)) continue;
    if (!tokens.includes(word)) tokens.push(word);
  }

  return {
    tokens,
    strengths: [...new Set(strengths)].sort(),
    pack,
    form,
  };
}

/** Edit distance, capped: returns 2 as soon as the distance exceeds 1. */
function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (la > lb) i++;
    else if (lb > la) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (la - i) + (lb - j) <= 1;
}

/** Same word, allowing one typo on longer words ("amoxiciline"). */
function sameToken(a: string, b: string): boolean {
  if (a === b) return true;
  return a.length >= 6 && b.length >= 6 && withinOneEdit(a, b);
}

/**
 * Similarity between two product signatures, 0..1. Anything below
 * MATCH_THRESHOLD should be treated as "not the same product".
 */
export function matchScore(a: ProductSignature, b: ProductSignature): number {
  if (a.tokens.length === 0 || b.tokens.length === 0) return 0;

  // Brand / molecule (the leading word) must agree.
  if (!sameToken(a.tokens[0], b.tokens[0])) return 0;

  const bothStrength = a.strengths.length > 0 && b.strengths.length > 0;
  if (bothStrength && a.strengths.join('|') !== b.strengths.join('|')) return 0;

  if (a.pack != null && b.pack != null && a.pack !== b.pack) return 0;

  const shared = a.tokens.filter((t) =>
    b.tokens.some((u) => sameToken(t, u)),
  ).length;
  // Dice coefficient: extra words on either side lower the score, so
  // "Doliprane" does not fully match "Doliprane Codeine".
  let score = (2 * shared) / (a.tokens.length + b.tokens.length);

  if (bothStrength) score += 0.15;
  // Only one side states a strength: plausible, but never high confidence.
  else if (a.strengths.length !== b.strengths.length) score -= 0.2;

  if (a.form && b.form && a.form !== b.form) score *= 0.6;
  if (a.pack != null && b.pack != null) score += 0.05;

  return Math.max(0, Math.min(1, Math.round(score * 1000) / 1000));
}

export function confidenceOf(score: number): MatchConfidence | null {
  if (score >= HIGH_CONFIDENCE_THRESHOLD) return 'HIGH';
  if (score >= MATCH_THRESHOLD) return 'MEDIUM';
  return null;
}

/**
 * The word to search the catalog with for a line: its leading significant
 * word (brand / molecule). Null when the name has nothing searchable.
 */
export function searchKey(sig: ProductSignature): string | null {
  const first = sig.tokens[0];
  return first && first.length >= 3 ? first : null;
}
