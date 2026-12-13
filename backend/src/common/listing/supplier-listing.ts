/**
 * Supplier listings as Algerian wholesalers actually send them:
 *
 *  - WhatsApp messages, one product per line with its free-units rate:
 *      "Zostine 20…….90%"   "Cebrex 100 B30 110%"   "Lexeryl…….0%(limité)"
 *  - "Stock disponible" PDFs: PRODUIT | PPA | RM% | Exp. | MG, often printed
 *    as two tables side by side, with long names wrapped over two lines.
 *  - Tables with PRODUITS | DATE | UG.
 *
 * Prices are regulated (the PPA is the same at every wholesaler), so what a
 * supplier competes on is the UG — "unités gratuites", free units as a
 * percentage of the paid ones — and the expiry date. Both are captured here.
 *
 * Pure functions, no I/O: unit-tested against real listings.
 */
import { parseDate, parseNumber } from '@/common/tabular/tabular-parser';

export interface ListingLine {
  name: string;
  /** Free units per 100 paid ("UG"). 50 = buy 10, get 5 free. */
  ugPercent: number | null;
  /** Discount % ("RM"). When only UG is known this is its equivalent. */
  discountPercent: number | null;
  /** Public price (PPA) when the listing prints one. */
  price: number | null;
  expiryDate: string | null;
  note: string | null;
}

export interface ListingResult {
  lines: ListingLine[];
  /** Lines that looked like products but could not be read reliably. */
  skipped: string[];
}

/** A UG rate as the equivalent discount: 50% UG = paying 100 for 150 = 33.33% off. */
export function ugToDiscount(ugPercent: number): number {
  if (!(ugPercent > 0)) return 0;
  return Math.round((ugPercent / (100 + ugPercent)) * 10000) / 100;
}

/** The UG rate a discount corresponds to: 33.33% off = 50% UG. */
export function discountToUg(discountPercent: number): number {
  if (!(discountPercent > 0) || discountPercent >= 100) return 0;
  const ug = (discountPercent / (100 - discountPercent)) * 100;
  // Listings print the rounded discount of a whole-number UG (16.67 → 20).
  const rounded = Math.round(ug);
  return Math.abs(ug - rounded) < 0.15 ? rounded : Math.round(ug * 100) / 100;
}

function finish(
  line: Omit<ListingLine, 'discountPercent' | 'ugPercent'> & {
    ugPercent: number | null;
    discountPercent: number | null;
  },
): ListingLine {
  let { ugPercent, discountPercent } = line;
  if (ugPercent != null && discountPercent == null) {
    discountPercent = ugToDiscount(ugPercent);
  } else if (discountPercent != null && ugPercent == null) {
    ugPercent = discountToUg(discountPercent);
  }
  return { ...line, ugPercent, discountPercent };
}

/** Keeps the last line for each product: a later message updates an earlier one. */
function dedupe(lines: ListingLine[]): ListingLine[] {
  const byName = new Map<string, ListingLine>();
  for (const line of lines) {
    const key = line.name.toLowerCase().replace(/\s+/g, ' ');
    byName.delete(key);
    byName.set(key, line);
  }
  return [...byName.values()];
}

// ── WhatsApp / pasted text ──────────────────────────────────────────────────

// "[3:23 PM, 12/2/2026] Sender name: " or "12/2/26, 15:23 - Sender: "
const CHAT_PREFIX =
  /^\s*(?:\[[^\]]{4,40}\]\s*[^:]{1,60}:\s*|\d{1,2}[/.]\d{1,2}[/.]\d{2,4},?\s+\d{1,2}:\d{2}(?:\s*[AP]M)?\s*-\s*[^:]{1,60}:\s*)/i;
const EMOJI =
  /\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|[\u{1F3FB}-\u{1F3FF}]/gu;
const HEADING =
  /^(arrivages?|promos?|promotions?|nouveaut[ée]s?|nouveaux?|disponibles?|stock disponible|liste|offres?|destockage|bonjour|bonsoir|salam|salut|merci|ug|produits?)\b[\s:!.*-]*$/i;
const HAS_WORD = /[a-zA-ZÀ-ɏ]{2,}/;
const DOT_LEADER = /[.…·_]{2,}|…/;

/**
 * Reads a pasted WhatsApp listing. A line is "name [dots] NN%" with optional
 * expiry (MM/YYYY), price ("1 250 DA") and a note in brackets; a bare name is
 * a product with no stated UG.
 */
export function parseListingText(text: string): ListingResult {
  const lines: ListingLine[] = [];
  const skipped: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    let raw = rawLine.replace(CHAT_PREFIX, '');
    const hadEmoji = EMOJI.test(raw);
    EMOJI.lastIndex = 0;
    raw = raw
      .replace(EMOJI, ' ')
      .replace(/[*_~]+/g, ' ')
      .trim();
    if (!raw || !HAS_WORD.test(raw)) continue;

    // WhatsApp cuts long messages with "…": a cut line cannot be trusted.
    const truncated =
      /(…|\.{3})\s*$/.test(raw) && !/%\s*(\([^)]*\))?\s*$/.test(raw);
    if (truncated) {
      skipped.push(raw);
      continue;
    }

    let rest = raw;
    let note: string | null = null;
    const noteMatch = rest.match(/\(([^)]{1,60})\)\s*$/);
    if (noteMatch && /%|\d\s*$/.test(rest.slice(0, noteMatch.index).trim())) {
      note = noteMatch[1].trim();
      rest = rest.slice(0, noteMatch.index).trim();
    }

    let expiryDate: string | null = null;
    const expiry = rest.match(/\b(\d{1,2}[/-](?:20)?\d{2})\b\s*$/);
    if (expiry && /%|\bug\b/i.test(rest)) {
      expiryDate = parseDate(expiry[1].replace('-', '/'));
      if (expiryDate) rest = rest.slice(0, expiry.index).trim();
    }

    let price: number | null = null;
    const priceMatch = rest.match(/(\d[\d\s.,]*)\s*(?:da|dzd|dinars?)\b/i);
    if (priceMatch) {
      price = parseNumber(priceMatch[1]);
      rest = (
        rest.slice(0, priceMatch.index) +
        ' ' +
        rest.slice((priceMatch.index ?? 0) + priceMatch[0].length)
      ).trim();
    }

    let ugPercent: number | null = null;
    // "… 90%", "…90 %", "150 % UG", "UG 150%", "UG: 150"
    const ug =
      rest.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*%\s*(?:ug\b)?\s*$/i) ??
      rest.match(/\bug\s*:?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*%?\s*$/i) ??
      rest.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*%\s*(?:ug\b)?/i);
    if (ug) {
      ugPercent = parseNumber(ug[1]);
      rest = (
        rest.slice(0, ug.index) +
        ' ' +
        rest.slice((ug.index ?? 0) + ug[0].length)
      ).trim();
    }

    const name = rest
      .replace(/\bug\b\s*:?\s*$/i, '')
      .replace(/[\s.…·_:=>|-]+$/u, '')
      .replace(/\s*[.…·_]{2,}\s*/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!name || !HAS_WORD.test(name)) continue;
    if (ugPercent == null && (hadEmoji || HEADING.test(name))) continue;
    // A leftover dot leader without a readable rate: don't guess.
    if (ugPercent == null && DOT_LEADER.test(rest)) {
      skipped.push(raw);
      continue;
    }
    if (ugPercent != null && (ugPercent < 0 || ugPercent > 1000)) {
      skipped.push(raw);
      continue;
    }

    lines.push(
      finish({
        name,
        ugPercent,
        discountPercent: null,
        price,
        expiryDate,
        note,
      }),
    );
  }

  return { lines: dedupe(lines), skipped };
}

/** True when pasted text is a listing this parser reads well on its own. */
export function looksLikeListing(text: string, result: ListingResult): boolean {
  const candidates = text
    .split(/\r?\n/)
    .filter((l) => HAS_WORD.test(l.replace(CHAT_PREFIX, ''))).length;
  if (result.lines.length < 3 || candidates === 0) return false;
  const withRate = result.lines.filter((l) => l.ugPercent != null).length;
  const shortLines = result.lines.filter(
    (l) => l.name.split(' ').length <= 8,
  ).length;
  // Mostly short product lines, and either rates or a plain list of names.
  return (
    shortLines / result.lines.length >= 0.9 &&
    (withRate / result.lines.length >= 0.3 ||
      result.lines.length / candidates >= 0.8)
  );
}

// ── Tables (PDF text layer) ─────────────────────────────────────────────────

export interface PositionedItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

type ColumnKind =
  | 'name'
  | 'price'
  | 'discount'
  | 'ug'
  | 'expiry'
  | 'margin'
  | 'quantity';

const HEADERS: Record<ColumnKind, string[]> = {
  name: [
    'produit',
    'produits',
    'designation',
    'article',
    'articles',
    'libelle',
    'product',
    'products',
    'medicament',
    'nom',
  ],
  price: ['ppa', 'prix', 'pu', 'price', 'shp', 'prix ppa', 'p p a'],
  discount: ['rm', 'rm%', 'remise', 'remise%', 'rem', 'rem%', 'discount'],
  ug: ['ug', 'ug%', 'u g', 'unites gratuites'],
  expiry: [
    'exp',
    'date',
    'peremption',
    'ddp',
    'date exp',
    'date peremption',
    'expiry',
    'exp date',
  ],
  margin: ['mg', 'marge', 'marge%'],
  quantity: ['qte', 'quantite', 'stock', 'qty', 'dispo'],
};

function headerKind(text: string): ColumnKind | null {
  const t = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[.:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  for (const [kind, names] of Object.entries(HEADERS) as [
    ColumnKind,
    string[],
  ][]) {
    if (names.includes(t)) return kind;
  }
  return null;
}

interface Block {
  left: number;
  right: number;
  /** Items left of this x are name text; the rest are column values. */
  valueStart: number;
  columns: Array<{ kind: ColumnKind; center: number }>;
}

interface Record_ {
  y: number;
  /** In reading order (a name can continue at the top of the next column). */
  nameParts: string[];
  values: Partial<Record<ColumnKind, string>>;
}

/**
 * Finds the header row of one page and splits it into side-by-side tables:
 * every "PRODUIT" header starts a new one.
 */
function findBlocks(
  items: PositionedItem[],
): { headerY: number; blocks: Block[] } | null {
  const byRow = new Map<number, PositionedItem[]>();
  for (const item of items) {
    if (!headerKind(item.text)) continue;
    const key = Math.round(item.y / 3);
    const row = byRow.get(key) ?? [];
    row.push(item);
    byRow.set(key, row);
  }
  let best: PositionedItem[] | null = null;
  for (const row of byRow.values()) {
    const kinds = new Set(row.map((i) => headerKind(i.text)));
    if (
      kinds.has('name') &&
      kinds.size >= 2 &&
      (!best || row[0].y > best[0].y)
    ) {
      best = row;
    }
  }
  if (!best) return null;

  const header = [...best].sort((a, b) => a.x - b.x);
  const blocks: Block[] = [];
  let previousRight = -Infinity;
  for (const cell of header) {
    const kind = headerKind(cell.text) as ColumnKind;
    if (kind === 'name') {
      blocks.push({
        left: Number.isFinite(previousRight) ? previousRight + 2 : -Infinity,
        right: Infinity,
        valueStart: Infinity,
        columns: [],
      });
      if (blocks.length > 1)
        blocks[blocks.length - 2].right = previousRight + 2;
    } else if (blocks.length > 0) {
      const block = blocks[blocks.length - 1];
      block.columns.push({ kind, center: cell.x + cell.width / 2 });
      // Values are right-aligned and wider than their header.
      block.valueStart = Math.min(block.valueStart, cell.x - 12);
    }
    previousRight = cell.x + cell.width;
  }
  const usable = blocks.filter((b) => b.columns.length > 0);
  return usable.length ? { headerY: header[0].y, blocks: usable } : null;
}

const VALUE_TEXT = /^[\d\s.,/%-]+$/;

/**
 * Reads the pages of a listing PDF. `pages` holds the text fragments of each
 * page with their positions (PDF coordinates: y grows upwards).
 */
export function parseListingPages(pages: PositionedItem[][]): ListingResult {
  const records: Record_[] = [];

  for (const items of pages) {
    const layout = findBlocks(items);
    if (!layout) continue;
    const body = items.filter(
      (i) => i.text.trim() !== '' && i.y < layout.headerY - 2,
    );

    for (const block of layout.blocks) {
      const inBlock = body.filter(
        (i) => i.x >= block.left && i.x < block.right,
      );
      const pageRecords: Record_[] = [];

      // 1. Each line of column values is one product.
      const valueItems = inBlock
        .filter(
          (i) => i.x >= block.valueStart && VALUE_TEXT.test(i.text.trim()),
        )
        .sort((a, b) => b.y - a.y);
      for (const item of valueItems) {
        let record = pageRecords.find((r) => Math.abs(r.y - item.y) <= 2);
        if (!record) {
          record = { y: item.y, nameParts: [], values: {} };
          pageRecords.push(record);
        }
        const center = item.x + item.width / 2;
        const column = block.columns.reduce((a, b) =>
          Math.abs(a.center - center) <= Math.abs(b.center - center) ? a : b,
        );
        record.values[column.kind] ??= item.text.trim();
      }
      pageRecords.sort((a, b) => b.y - a.y);

      // 2. Name text belongs to the product line at or just above it (a long
      //    name wraps onto a second line below its values).
      const nameItems = inBlock
        .filter((i) => i.x < block.valueStart)
        .sort((a, b) => b.y - a.y || a.x - b.x);
      for (const item of nameItems) {
        let owner: Record_ | undefined;
        for (const record of pageRecords) {
          if (record.y >= item.y - 2.5) owner = record;
          else break;
        }
        // Text above the first product line continues the previous column.
        owner ??= records[records.length - 1];
        owner?.nameParts.push(item.text.trim());
      }
      records.push(...pageRecords);
    }
  }

  const lines: ListingLine[] = [];
  const skipped: string[] = [];
  for (const record of records) {
    const name = record.nameParts.join(' ').replace(/\s+/g, ' ').trim();
    if (!name || !HAS_WORD.test(name)) {
      if (name) skipped.push(name);
      continue;
    }
    const num = (kind: ColumnKind) =>
      record.values[kind] != null ? parseNumber(record.values[kind]) : null;
    const discount = num('discount');
    const ug = num('ug');
    lines.push(
      finish({
        name,
        ugPercent: ug != null && ug >= 0 ? ug : null,
        discountPercent:
          discount != null && discount >= 0 && discount < 100 ? discount : null,
        price: ((p) => (p != null && p > 0.05 ? p : null))(num('price')),
        expiryDate: record.values.expiry
          ? parseDate(record.values.expiry)
          : null,
        note: null,
      }),
    );
  }
  return { lines: dedupe(lines), skipped };
}
