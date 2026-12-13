/**
 * Spreadsheet / CSV parsing for supplier price lists, pharmacy orders and
 * bulk product lists — no OCR or AI needed when the file is tabular.
 *
 * Handles .xlsx / .xls / .ods / .csv / .tsv, French/English/Arabic headers,
 * French number formats ("1 234,50 DA") and Excel date serials.
 */
import * as XLSX from 'xlsx';

export type TabularColumn =
  | 'name'
  | 'price'
  | 'quantity'
  | 'expiry'
  | 'discount'
  | 'freeUnits'
  | 'manufacturer'
  | 'currency'
  | 'code'
  | 'total';

export interface ParsedTable {
  /** Non-empty rows, each cell as trimmed text. */
  rows: string[][];
  sheetName: string | null;
}

export interface ColumnMapping {
  headerRowIndex: number;
  columns: Partial<Record<TabularColumn, number>>;
}

export interface TabularLine {
  rowNumber: number;
  name: string;
  code: string | null;
  price: number | null;
  quantity: number | null;
  total: number | null;
  expiryDate: string | null;
  discountPercent: number | null;
  freeUnits: number | null;
  manufacturer: string | null;
  currency: string | null;
}

const SPREADSHEET_EXTENSIONS = [
  '.xlsx',
  '.xls',
  '.xlsm',
  '.ods',
  '.csv',
  '.tsv',
];
const SPREADSHEET_MIME_HINTS = [
  'spreadsheet',
  'excel',
  'csv',
  'tab-separated',
  'opendocument.spreadsheet',
];

export function isSpreadsheetFile(
  fileName: string | null | undefined,
  mimeType: string | null | undefined,
): boolean {
  const name = (fileName ?? '').toLowerCase();
  if (SPREADSHEET_EXTENSIONS.some((ext) => name.endsWith(ext))) return true;
  const mime = (mimeType ?? '').toLowerCase();
  return SPREADSHEET_MIME_HINTS.some((hint) => mime.includes(hint));
}

/** Parses the first non-empty sheet into rows of text cells. */
export function parseTabularFile(
  buffer: Buffer,
  fileName?: string,
): ParsedTable {
  const lower = (fileName ?? '').toLowerCase();
  const isText = lower.endsWith('.csv') || lower.endsWith('.tsv');
  const workbook = isText
    ? XLSX.read(decodeText(buffer), {
        type: 'string',
        // Keep cells as text: SheetJS would read the French decimal "210,5"
        // as 2105. parseNumber() handles locale formats instead.
        raw: true,
        FS: lower.endsWith('.tsv') ? '\t' : detectDelimiter(decodeText(buffer)),
      })
    : XLSX.read(buffer, { type: 'buffer', cellDates: false });

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
      blankrows: false,
    });
    const rows = raw
      .map((r) => (Array.isArray(r) ? r.map(cellToText) : []))
      .filter((r) => r.some((c) => c !== ''));
    if (rows.length > 0) return { rows, sheetName };
  }
  return { rows: [], sheetName: null };
}

function decodeText(buffer: Buffer): string {
  // Strip a UTF-8 BOM; fall back to latin1 when the bytes aren't valid UTF-8
  // (common for CSVs exported by older French Excel installs).
  const utf8 = buffer.toString('utf8').replace(/^\uFEFF/, '');
  return utf8.includes('\uFFFD') ? buffer.toString('latin1') : utf8;
}

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 5).join('\n');
  const counts = [';', ',', '\t', '|'].map((d) => ({
    d,
    n: sample.split(d).length,
  }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 1 ? counts[0].d : ',';
}

function cellToText(cell: unknown): string {
  if (cell == null) return '';
  if (typeof cell === 'number') return String(cell);
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  if (typeof cell === 'string') return cell.replace(/\s+/g, ' ').trim();
  if (typeof cell === 'boolean') return cell ? 'true' : 'false';
  return '';
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[._:/()-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Synonyms are matched against the accent-stripped, lower-cased header.
const HEADER_SYNONYMS: Record<TabularColumn, string[]> = {
  name: [
    'designation',
    'produit',
    'produits',
    'products',
    'articles',
    'product',
    'product name',
    'article',
    'libelle',
    'nom',
    'name',
    'item',
    'medicament',
    'description',
    'denomination',
    'nom commercial',
    'المنتج',
    'التسمية',
    'الدواء',
    'اسم المنتج',
  ],
  code: [
    'code',
    'ref',
    'reference',
    'cip',
    'ndc',
    'ean',
    'code barre',
    'barcode',
    'sku',
    'الرمز',
  ],
  price: [
    'prix',
    'price',
    'pu',
    'p u',
    'prix unitaire',
    'unit price',
    'ppa',
    'shp',
    'prix achat',
    'prix d achat',
    'prix ht',
    'prix grossiste',
    'tarif',
    'pght',
    'cost',
    'unit cost',
    'السعر',
    'سعر الوحدة',
  ],
  quantity: [
    'qte',
    'quantite',
    'quantity',
    'qty',
    'stock',
    'colisage',
    'nombre',
    'الكمية',
  ],
  total: [
    'total',
    'montant',
    'amount',
    'total ht',
    'montant ht',
    'line total',
    'المبلغ',
  ],
  expiry: [
    'peremption',
    'date peremption',
    'date de peremption',
    'exp',
    'expiry',
    'expiration',
    'date exp',
    'ddp',
    'dlu',
    'use by',
    'تاريخ الانتهاء',
    'الصلاحية',
  ],
  discount: [
    'remise',
    'remise %',
    'rm',
    'rm%',
    'rm %',
    'discount',
    'discount %',
    'rabais',
    'تخفيض',
  ],
  freeUnits: [
    'ug',
    'u g',
    'unites gratuites',
    'unite gratuite',
    'gratuit',
    'free',
    'free units',
    'bonus',
    'مجاني',
  ],
  manufacturer: [
    'laboratoire',
    'labo',
    'fabricant',
    'manufacturer',
    'brand',
    'marque',
    'المخبر',
    'الصانع',
  ],
  currency: ['devise', 'currency', 'monnaie', 'العملة'],
};

// Currency / tax suffixes stripped before matching: "PU (DA)", "Prix HT €".
const HEADER_NOISE = /\b(da|dzd|eur|euro|usd|dh|dt|ttc|ht|en)\b|[€$]/g;

function matchHeader(cell: string): TabularColumn | null {
  const h = normalizeHeader(cell)
    .replace(HEADER_NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!h) return null;
  // Exact synonym first, then "starts with" (e.g. "prix unitaire (da)").
  for (const [col, syns] of Object.entries(HEADER_SYNONYMS) as [
    TabularColumn,
    string[],
  ][]) {
    if (syns.includes(h)) return col;
  }
  for (const [col, syns] of Object.entries(HEADER_SYNONYMS) as [
    TabularColumn,
    string[],
  ][]) {
    if (syns.some((s) => h.startsWith(`${s} `))) return col;
  }
  return null;
}

/**
 * Finds the header row (within the first 15 rows) that names a product column
 * plus at least one other known column.
 */
export function detectColumns(rows: string[][]): ColumnMapping | null {
  const limit = Math.min(rows.length, 15);
  let best: ColumnMapping | null = null;
  let bestCount = 0;
  for (let i = 0; i < limit; i++) {
    const columns: Partial<Record<TabularColumn, number>> = {};
    rows[i].forEach((cell, idx) => {
      const col = matchHeader(cell);
      if (col && columns[col] === undefined) columns[col] = idx;
    });
    const count = Object.keys(columns).length;
    if (columns.name !== undefined && count >= 2 && count > bestCount) {
      best = { headerRowIndex: i, columns };
      bestCount = count;
    }
  }
  return best;
}

/** Parses "1 234,50 DA", "1.234,50", "1,234.50", "12%" → number. */
export function parseNumber(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;
  s = s.replace(/[^\d,.-]/g, '');
  if (!s || s === '-' || s === '.' || s === ',') return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // The right-most separator is the decimal one.
    s =
      lastComma > lastDot
        ? s.replace(/\./g, '').replace(',', '.')
        : s.replace(/,/g, '');
  } else if (lastComma > -1) {
    const decimals = s.length - lastComma - 1;
    const commas = s.split(',').length - 1;
    // "1,234" (thousands) vs "12,5" (decimal)
    s =
      commas === 1 && decimals !== 3
        ? s.replace(',', '.')
        : s.replace(/,/g, '');
  } else if ((s.match(/\./g) ?? []).length > 1) {
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Excel serial, ISO, DD/MM/YYYY (Algerian/French default), MM/YYYY → YYYY-MM-DD. */
export function parseDate(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (serial > 20000 && serial < 80000) {
      const ms = Math.round((serial - 25569) * 86_400_000);
      return new Date(ms).toISOString().slice(0, 10);
    }
  }
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) {
    const year = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    let day = +m[1];
    let month = +m[2];
    if (month > 12 && day <= 12) [day, month] = [month, day];
    return iso(year, month, day);
  }
  // "06/2027" or "06-27": expiry month → last day of that month.
  m = s.match(/^(\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) {
    const year = m[2].length === 2 ? 2000 + +m[2] : +m[2];
    const month = +m[1];
    if (month >= 1 && month <= 12) {
      const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
      return iso(year, month, last);
    }
  }
  return null;
}

function iso(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const CURRENCY_IN_TEXT: Array<[RegExp, string]> = [
  [/\b(da|dzd|dinars?)\b/i, 'DZD'],
  [/€|\beur\b|\beuros?\b/i, 'EUR'],
  [/\$|\busd\b/i, 'USD'],
  [/\b(dt|tnd)\b/i, 'TND'],
  [/\b(dh|mad)\b/i, 'MAD'],
];

function currencyFrom(...texts: (string | undefined)[]): string | null {
  for (const t of texts) {
    if (!t) continue;
    for (const [re, code] of CURRENCY_IN_TEXT) if (re.test(t)) return code;
  }
  return null;
}

/** Turns a parsed table into product lines using the detected header row. */
export function extractLines(
  table: ParsedTable,
  mapping: ColumnMapping | null = detectColumns(table.rows),
): TabularLine[] {
  if (!mapping) return [];
  const { columns, headerRowIndex } = mapping;
  const header = table.rows[headerRowIndex] ?? [];
  const cell = (row: string[], col: TabularColumn) =>
    columns[col] !== undefined ? (row[columns[col]] ?? '') : '';

  const lines: TabularLine[] = [];
  for (let i = headerRowIndex + 1; i < table.rows.length; i++) {
    const row = table.rows[i];
    const name = cell(row, 'name').trim();
    if (!name || name.length < 2) continue;
    // Skip subtotal / footer rows.
    if (
      /^(total|sous[- ]total|subtotal|montant total|المجموع)\b/i.test(
        normalizeHeader(name),
      )
    )
      continue;

    const price = parseNumber(cell(row, 'price'));
    const quantity = parseNumber(cell(row, 'quantity'));
    const total = parseNumber(cell(row, 'total'));
    const discount = parseNumber(cell(row, 'discount'));
    const free = parseNumber(cell(row, 'freeUnits'));

    lines.push({
      rowNumber: i + 1,
      name,
      code: cell(row, 'code').trim() || null,
      price: price != null && price >= 0 ? price : null,
      quantity: quantity != null && quantity >= 0 ? Math.round(quantity) : null,
      total: total != null && total >= 0 ? total : null,
      expiryDate: parseDate(cell(row, 'expiry')),
      discountPercent:
        discount != null && discount >= 0 && discount <= 100 ? discount : null,
      freeUnits: free != null && free >= 0 ? Math.round(free) : null,
      manufacturer: cell(row, 'manufacturer').trim() || null,
      currency:
        currencyFrom(
          cell(row, 'currency'),
          cell(row, 'price'),
          header[columns.price ?? -1],
        ) ?? null,
    });
  }
  return lines;
}

/** Plain-text rendering for the AI fallback when no header row is detected. */
export function tableToText(table: ParsedTable, maxRows = 2000): string {
  return table.rows
    .slice(0, maxRows)
    .map((r) => r.filter((c) => c !== '').join(' | '))
    .join('\n');
}
