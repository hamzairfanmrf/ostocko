/**
 * Turns the text of a purchase order / invoice (from a PDF text layer or
 * from OCR) into order lines. Pure functions — unit-tested.
 *
 * Three sources, tried in this order by the service:
 *  1. real tables (OCR tables, or PDF text grouped into columns) with a
 *     recognisable header row  → the spreadsheet parser handles them;
 *  2. rows of cells without a header → first text cell is the product,
 *     the numbers after it are quantity / unit price / total;
 *  3. plain text lines → trailing numbers are quantity / unit price / total.
 */
import {
  detectColumns,
  extractLines,
  parseNumber,
} from '@/common/tabular/tabular-parser';
import type { PriceCheckInputLine } from './price-check.engine';

export interface PositionedText {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Groups positioned text fragments (one PDF page) into rows of cells:
 * fragments on the same baseline form a row; a horizontal gap wider than
 * about two characters starts a new cell.
 */
export function rowsFromPositionedText(items: PositionedText[]): string[][] {
  const fragments = items
    .filter((i) => i.text.trim() !== '')
    .sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PositionedText[][] = [];
  for (const item of fragments) {
    const row = rows[rows.length - 1];
    const tolerance = Math.max(2, item.height * 0.5);
    if (row && Math.abs(row[0].y - item.y) <= tolerance) row.push(item);
    else rows.push([item]);
  }

  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    const cells: string[] = [];
    let current = '';
    let lastEnd = 0;
    for (const item of row) {
      const charWidth =
        item.text.length > 0 ? item.width / item.text.length : item.height / 2;
      const gap = item.x - lastEnd;
      if (current === '') current = item.text;
      else if (gap > Math.max(charWidth * 2.2, 6)) {
        cells.push(current.trim());
        current = item.text;
      } else current += (gap > charWidth * 0.3 ? ' ' : '') + item.text;
      lastEnd = item.x + item.width;
    }
    if (current.trim()) cells.push(current.trim());
    return cells;
  });
}

// Lines of a document that are never products.
const NOISE =
  /^(total|sous[- ]?total|subtotal|montant|tva|t\.v\.a|remise|net a payer|timbre|page|date|facture|invoice|bon de|commande n|order n|client|adresse|address|tel|tél|fax|email|e-mail|nif|nis|rc|rib|ai|art|code client|mode de|arrete|arrêté|signature|cachet)\b/i;

const HAS_WORD = /[a-zA-ZÀ-ɏ؀-ۿ]{3,}/;

function isProductName(name: string): boolean {
  const n = name.trim();
  return n.length >= 3 && HAS_WORD.test(n) && !NOISE.test(n);
}

/**
 * Picks quantity and unit price out of the numbers that follow a product
 * name. When three numbers satisfy quantity × price ≈ total, that reading
 * wins; otherwise the first is the quantity and the second the price.
 */
export function readQuantityAndPrice(numbers: number[]): {
  quantity: number | null;
  price: number | null;
} {
  for (let i = 0; i + 2 < numbers.length; i++) {
    const [a, b, c] = [numbers[i], numbers[i + 1], numbers[i + 2]];
    if (a > 0 && b > 0 && Math.abs(a * b - c) <= Math.max(0.02, c * 0.01)) {
      // The whole number is the quantity ("250,00  10  2 500,00" also works).
      return Number.isInteger(a) || !Number.isInteger(b)
        ? { quantity: Math.round(a), price: b }
        : { quantity: Math.round(b), price: a };
    }
  }
  if (numbers.length >= 2) {
    return { quantity: Math.round(numbers[0]), price: numbers[1] };
  }
  if (numbers.length === 1) {
    return Number.isInteger(numbers[0]) && numbers[0] < 100_000
      ? { quantity: numbers[0], price: null }
      : { quantity: null, price: numbers[0] };
  }
  return { quantity: null, price: null };
}

/** Rows of cells → order lines (with or without a header row). */
export function linesFromRows(rows: string[][]): PriceCheckInputLine[] {
  const table = { rows, sheetName: null };
  const mapping = detectColumns(rows);
  if (mapping) {
    return extractLines(table, mapping)
      .filter((l) => isProductName(l.name))
      .map((l) => ({
        rowNumber: l.rowNumber,
        name: l.name,
        quantity: l.quantity,
        currentPrice:
          l.price ??
          (l.total != null && l.quantity ? l.total / l.quantity : null),
      }));
  }

  const lines: PriceCheckInputLine[] = [];
  rows.forEach((row, index) => {
    const cells = row.map((c) => c.trim()).filter((c) => c !== '');
    if (cells.length === 1) {
      const line = lineFromText(cells[0], index + 1);
      if (line) lines.push(line);
      return;
    }
    const nameIndex = cells.findIndex((c) => HAS_WORD.test(c));
    if (nameIndex === -1 || !isProductName(cells[nameIndex])) return;
    const numbers = cells
      .slice(nameIndex + 1)
      .map((c) => (/[a-zA-Z]{3,}/.test(c) ? null : parseNumber(c)))
      .filter((n): n is number => n != null && n >= 0);
    const { quantity, price } = readQuantityAndPrice(numbers);
    lines.push({
      rowNumber: index + 1,
      name: cells[nameIndex],
      quantity,
      currentPrice: price,
    });
  });
  return lines;
}

const NUMERIC_TOKEN = /^\d[\d.,]*$/;

/**
 * One plain-text line → order line: the trailing run of numbers is
 * quantity / price / total, everything before it is the product name.
 * A line without any trailing number is not treated as a product.
 */
export function lineFromText(
  raw: string,
  rowNumber: number,
): PriceCheckInputLine | null {
  const text = raw.replace(/\s+/g, ' ').trim();
  // Column separators from OCR / copy-paste.
  if (/[|;\t]/.test(raw) || / {2,}/.test(raw)) {
    const cells = raw.split(/\s*[|;\t]\s*| {2,}/).filter((c) => c.trim());
    if (cells.length > 1) return linesFromCells(cells, rowNumber);
  }

  const tokens = text.split(' ');
  const tail: string[] = [];
  while (
    tokens.length > 1 &&
    tail.length < 6 &&
    NUMERIC_TOKEN.test(stripCurrency(tokens[tokens.length - 1]))
  ) {
    tail.unshift(stripCurrency(tokens.pop() as string));
  }
  const name = tokens.join(' ').replace(/[\s:.-]+$/, '');
  if (tail.length === 0 || !isProductName(name)) return null;

  const { quantity, price } = readQuantityAndPrice(mergeThousands(tail));
  return { rowNumber, name, quantity, currentPrice: price };
}

function linesFromCells(
  cells: string[],
  rowNumber: number,
): PriceCheckInputLine | null {
  const [line] = linesFromRows([cells]);
  return line ? { ...line, rowNumber } : null;
}

function stripCurrency(token: string): string {
  return token.replace(/(da|dzd|dh|dt|€|\$|%)$/i, '');
}

/**
 * "2 500,00" is one number written with a space as thousands separator, but
 * "10 250,00" is a quantity followed by a price. Every way of joining the
 * tokens is tried; a reading where quantity × price = total wins, and among
 * those the one with the fewest numbers ("10 250,00 2 500,00" is
 * 10 × 250 = 2 500, not 250 × 2 = 500).
 */
function mergeThousands(tokens: string[]): number[] {
  const plain = tokens
    .map((t) => parseNumber(t))
    .filter((n): n is number => n != null);
  if (tokens.length < 3 || tokens.length > 6) return plain;

  const consistent = (nums: number[]) =>
    nums.some(
      (a, i) =>
        i + 2 < nums.length &&
        a > 0 &&
        Math.abs(a * nums[i + 1] - nums[i + 2]) <=
          Math.max(0.02, nums[i + 2] * 0.01),
    );

  let best: number[] | null = null;
  const gaps = tokens.length - 1;
  for (let mask = 0; mask < 1 << gaps; mask++) {
    const groups: string[] = [tokens[0]];
    let valid = true;
    for (let g = 0; g < gaps && valid; g++) {
      const next = tokens[g + 1];
      if (mask & (1 << g)) {
        // Join only "ddd" groups onto a 1–3 digit lead: 2 500,00 / 12 500.
        const current = groups[groups.length - 1];
        valid =
          /^\d{1,3}(\d{3})*$/.test(current) && /^\d{3}([.,]\d+)?$/.test(next);
        groups[groups.length - 1] = current + next;
      } else groups.push(next);
    }
    if (!valid) continue;
    const nums = groups
      .map((g) => parseNumber(g))
      .filter((n): n is number => n != null);
    if (consistent(nums) && (!best || nums.length < best.length)) best = nums;
  }
  return best ?? plain;
}

/** Whole document text → order lines. */
export function linesFromText(text: string): PriceCheckInputLine[] {
  const rawLines = text.split(/\r?\n/);
  // A header line with real column separators → parse as a table.
  const rows = rawLines
    .map((l) => l.split(/\s*[|;\t]\s*| {2,}/).map((c) => c.trim()))
    .filter((r) => r.some((c) => c !== ''));
  if (detectColumns(rows)) return linesFromRows(rows);

  const lines: PriceCheckInputLine[] = [];
  rawLines.forEach((raw, index) => {
    const line = lineFromText(raw, index + 1);
    if (line) lines.push(line);
  });
  return lines;
}
