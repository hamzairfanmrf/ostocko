import * as XLSX from 'xlsx';
import {
  detectColumns,
  extractLines,
  isSpreadsheetFile,
  parseDate,
  parseNumber,
  parseTabularFile,
  tableToText,
} from './tabular-parser';

function xlsxBuffer(rows: unknown[][]): Buffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Tarif');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

describe('parseNumber', () => {
  it.each([
    ['1 234,50 DA', 1234.5],
    ['1.234,50', 1234.5],
    ['1,234.50', 1234.5],
    ['12,5', 12.5],
    ['1,234', 1234],
    ['15%', 15],
    ['450', 450],
    ['', null],
    ['—', null],
  ])('%s → %s', (raw, expected) => {
    expect(parseNumber(raw)).toBe(expected);
  });
});

describe('parseDate', () => {
  it.each([
    ['2027-06-30', '2027-06-30'],
    ['30/06/2027', '2027-06-30'],
    ['05/03/2027', '2027-03-05'], // DD/MM by default
    ['06/2027', '2027-06-30'], // month-only expiry → end of month
    ['06/27', '2027-06-30'],
    ['46568', '2027-06-30'], // Excel serial
    ['n/a', null],
  ])('%s → %s', (raw, expected) => {
    expect(parseDate(raw)).toBe(expected);
  });
});

describe('isSpreadsheetFile', () => {
  it('recognises spreadsheet extensions and MIME types', () => {
    expect(isSpreadsheetFile('tarif.XLSX', null)).toBe(true);
    expect(isSpreadsheetFile('liste.xls', null)).toBe(true);
    expect(isSpreadsheetFile('x', 'text/csv')).toBe(true);
    expect(isSpreadsheetFile('scan.pdf', 'application/pdf')).toBe(false);
    expect(isSpreadsheetFile('photo.jpg', 'image/jpeg')).toBe(false);
  });
});

describe('supplier price list (xlsx, French headers)', () => {
  const buffer = xlsxBuffer([
    ['SARL MedDistrib — Tarif Décembre 2026'],
    [],
    [
      'Code',
      'Désignation',
      'Laboratoire',
      'PU (DA)',
      'Qté',
      'UG',
      'Péremption',
    ],
    [
      'P001',
      'Paracétamol 500mg B/20',
      'Saidal',
      '1 250,00',
      '400',
      '10',
      '06/2028',
    ],
    [
      'A002',
      'Amoxicilline 1g B/12',
      'Biopharm',
      '890,5',
      '120',
      '',
      '15/03/2027',
    ],
    ['', '', '', '', '', '', ''],
    ['', 'TOTAL', '', '', '', '', ''],
  ]);

  it('finds the header row below a title and maps columns', () => {
    const table = parseTabularFile(buffer, 'tarif.xlsx');
    const mapping = detectColumns(table.rows);
    expect(mapping?.headerRowIndex).toBe(1); // blank row is dropped
    expect(mapping?.columns).toMatchObject({
      code: 0,
      name: 1,
      manufacturer: 2,
      price: 3,
      quantity: 4,
      freeUnits: 5,
      expiry: 6,
    });
  });

  it('extracts clean product lines with currency from the header', () => {
    const lines = extractLines(parseTabularFile(buffer, 'tarif.xlsx'));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      code: 'P001',
      name: 'Paracétamol 500mg B/20',
      manufacturer: 'Saidal',
      price: 1250,
      quantity: 400,
      freeUnits: 10,
      expiryDate: '2028-06-30',
      currency: 'DZD',
    });
    expect(lines[1]).toMatchObject({ price: 890.5, expiryDate: '2027-03-15' });
  });
});

describe('CSV with semicolons and Arabic headers', () => {
  it('parses delimiter and headers', () => {
    const csv = Buffer.from(
      '﻿المنتج;السعر;الكمية\nDoliprane 1g;320;50\nSpasfon;210,5;30\n',
    );
    const lines = extractLines(parseTabularFile(csv, 'commande.csv'));
    expect(lines.map((l) => [l.name, l.price, l.quantity])).toEqual([
      ['Doliprane 1g', 320, 50],
      ['Spasfon', 210.5, 30],
    ]);
  });
});

describe('fallback', () => {
  it('returns no lines without a recognisable header, and renders text for AI', () => {
    const table = parseTabularFile(
      Buffer.from('foo,bar\nParacetamol 500,12\n'),
      'x.csv',
    );
    expect(detectColumns(table.rows)).toBeNull();
    expect(extractLines(table)).toEqual([]);
    expect(tableToText(table)).toContain('Paracetamol 500 | 12');
  });
});
