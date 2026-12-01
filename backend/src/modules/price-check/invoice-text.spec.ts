import {
  lineFromText,
  linesFromRows,
  linesFromText,
  readQuantityAndPrice,
  rowsFromPositionedText,
} from './invoice-text';

describe('rowsFromPositionedText', () => {
  const item = (text: string, x: number, y: number) => ({
    text,
    x,
    y,
    width: text.length * 5,
    height: 10,
  });

  it('groups fragments into rows and columns, top to bottom', () => {
    const rows = rowsFromPositionedText([
      item('10', 300, 680),
      item('Désignation', 40, 700),
      item('Qté', 300, 700),
      item('PU', 380, 700),
      item('DOLIPRANE', 40, 680),
      item('1G CP B/8', 93, 680),
      item('250,00', 380, 680),
    ]);
    expect(rows).toEqual([
      ['Désignation', 'Qté', 'PU'],
      ['DOLIPRANE 1G CP B/8', '10', '250,00'],
    ]);
  });
});

describe('readQuantityAndPrice', () => {
  it('uses quantity × price = total to read three numbers', () => {
    expect(readQuantityAndPrice([10, 250, 2500])).toEqual({
      quantity: 10,
      price: 250,
    });
    expect(readQuantityAndPrice([250.5, 4, 1002])).toEqual({
      quantity: 4,
      price: 250.5,
    });
  });

  it('skips a leading code column when a later triple is consistent', () => {
    expect(readQuantityAndPrice([4012, 5, 380, 1900])).toEqual({
      quantity: 5,
      price: 380,
    });
  });

  it('reads two numbers as quantity then price', () => {
    expect(readQuantityAndPrice([3, 260])).toEqual({ quantity: 3, price: 260 });
  });
});

describe('linesFromRows', () => {
  it('uses the header row when there is one', () => {
    expect(
      linesFromRows([
        ['FACTURE N° 2026/118'],
        ['Désignation', 'Qté', 'PU', 'Montant'],
        ['DOLIPRANE 1G CP B/8', '10', '250,00', '2 500,00'],
        ['Total HT', '', '', '2 500,00'],
      ]),
    ).toEqual([
      {
        rowNumber: 3,
        name: 'DOLIPRANE 1G CP B/8',
        quantity: 10,
        currentPrice: 250,
      },
    ]);
  });

  it('reads headerless rows and drops totals and contact lines', () => {
    const lines = linesFromRows([
      ['Tél', '021 23 45 67'],
      ['Amoxicilline 500mg gél B/12', '5', '380,00', '1 900,00'],
      ['TVA 19%', '361,00'],
    ]);
    expect(lines).toEqual([
      {
        rowNumber: 2,
        name: 'Amoxicilline 500mg gél B/12',
        quantity: 5,
        currentPrice: 380,
      },
    ]);
  });
});

describe('lineFromText', () => {
  it('splits the trailing numbers off the product name', () => {
    expect(lineFromText('DOLIPRANE 1G CP B/8 10 250,00 2500,00', 4)).toEqual({
      rowNumber: 4,
      name: 'DOLIPRANE 1G CP B/8',
      quantity: 10,
      currentPrice: 250,
    });
  });

  it('understands a space as thousands separator', () => {
    expect(
      lineFromText('Augmentin 1g sachets B/12 4 950,00 3 800,00', 1),
    ).toEqual({
      rowNumber: 1,
      name: 'Augmentin 1g sachets B/12',
      quantity: 4,
      currentPrice: 950,
    });
  });

  it('ignores lines without numbers and non-product lines', () => {
    expect(lineFromText('Pharmacie Centrale Alger', 1)).toBeNull();
    expect(lineFromText('Total HT 12 500,00', 2)).toBeNull();
    expect(lineFromText('Date : 30/11/2026', 3)).toBeNull();
  });
});

describe('linesFromText', () => {
  it('reads an OCR page of an invoice', () => {
    const text = [
      'SARL PHARMA DISTRIB',
      'Facture N° 118 du 30/11/2026',
      'Désignation Qté PU Montant',
      'DOLIPRANE 1G CP B/8 10 250,00 2 500,00',
      'Spasfon 80mg cp B/30 2 300,00 600,00',
      'Total HT 3 100,00',
    ].join('\n');
    expect(
      linesFromText(text).map((l) => [l.name, l.quantity, l.currentPrice]),
    ).toEqual([
      ['DOLIPRANE 1G CP B/8', 10, 250],
      ['Spasfon 80mg cp B/30', 2, 300],
    ]);
  });

  it('parses a pasted table with separators and a header', () => {
    const lines = linesFromText(
      'Produit | Quantité | Prix\nDoliprane 1g | 3 | 260',
    );
    expect(lines).toEqual([
      { rowNumber: 2, name: 'Doliprane 1g', quantity: 3, currentPrice: 260 },
    ]);
  });
});
