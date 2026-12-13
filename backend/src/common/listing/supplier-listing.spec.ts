import { listingPage } from './__fixtures__/listing-page';
import {
  discountToUg,
  looksLikeListing,
  parseListingPages,
  parseListingText,
  ugToDiscount,
} from './supplier-listing';

describe('UG ↔ discount', () => {
  it('converts free units to the equivalent discount', () => {
    expect(ugToDiscount(20)).toBe(16.67);
    expect(ugToDiscount(50)).toBe(33.33);
    expect(ugToDiscount(140)).toBe(58.33);
    expect(ugToDiscount(0)).toBe(0);
  });

  it('recovers the whole-number UG behind a printed discount', () => {
    expect(discountToUg(16.67)).toBe(20);
    expect(discountToUg(9.09)).toBe(10);
    expect(discountToUg(47.37)).toBe(90);
    expect(discountToUg(60)).toBe(150);
    expect(discountToUg(0)).toBe(0);
  });
});

describe('parseListingText (WhatsApp)', () => {
  const text = [
    '[3:23 PM, 12/2/2026] Saad Ahmad Turkey: Cronolone neo',
    'Utrogestan 200',
    '',
    'Amoclan 500 sachet 50%',
    'Oravex gel (Aphtes) 90%',
    'Cebrex 100 B30 110%',
    'Zecuf S.S 15%',
    'Clavodex duo 70%',
    'Clavodex duo 60%',
    'Vit c 1G effe…',
    '[3:23 PM, 12/2/2026] Saad Ahmad Turkey: 💥Arrivage💥',
    'Crestatine 10…….50%',
    'Duspaverine 100/200..40%',
    'Lexeryl…….0%(limité)',
    'Trois B………..10% ',
    'Theranox0,4 ..... 50%',
    'Theranox 0,6…..2…',
  ].join('\n');
  const result = parseListingText(text);
  const get = (name: string) => result.lines.find((l) => l.name === name);

  it('reads the product and its UG rate', () => {
    expect(get('Amoclan 500 sachet')).toMatchObject({
      ugPercent: 50,
      discountPercent: 33.33,
    });
    expect(get('Crestatine 10')?.ugPercent).toBe(50);
    expect(get('Duspaverine 100/200')?.ugPercent).toBe(40);
    expect(get('Trois B')?.ugPercent).toBe(10);
    expect(get('Theranox0,4')?.ugPercent).toBe(50);
  });

  it('keeps digits and brackets that belong to the name', () => {
    expect(get('Cebrex 100 B30')?.ugPercent).toBe(110);
    expect(get('Oravex gel (Aphtes)')?.ugPercent).toBe(90);
    expect(get('Zecuf S.S')?.ugPercent).toBe(15);
  });

  it('strips the chat prefix and accepts bare product names', () => {
    expect(get('Cronolone neo')).toMatchObject({
      ugPercent: null,
      discountPercent: null,
    });
    expect(get('Utrogestan 200')).toBeDefined();
  });

  it('reads a 0% rate and its note', () => {
    expect(get('Lexeryl')).toMatchObject({ ugPercent: 0, note: 'limité' });
  });

  it('drops headings and never guesses from a line WhatsApp cut off', () => {
    expect(result.lines.some((l) => /arrivage/i.test(l.name))).toBe(false);
    expect(result.skipped).toEqual(['Vit c 1G effe…', 'Theranox 0,6…..2…']);
    expect(result.lines.some((l) => l.name.startsWith('Theranox 0,6'))).toBe(
      false,
    );
  });

  it('keeps the latest rate when a product is listed twice', () => {
    expect(result.lines.filter((l) => l.name === 'Clavodex duo')).toHaveLength(
      1,
    );
    expect(get('Clavodex duo')?.ugPercent).toBe(60);
  });

  it('recognises this as a listing', () => {
    expect(looksLikeListing(text, result)).toBe(true);
  });

  it('reads a rate written with UG and an expiry date', () => {
    const { lines } = parseListingText('Humer adulte 150 % UG 08/2027');
    expect(lines[0]).toMatchObject({
      name: 'Humer adulte',
      ugPercent: 150,
      discountPercent: 60,
      expiryDate: '2027-08-31',
    });
  });

  it('does not treat ordinary prose as a listing', () => {
    const prose =
      'Bonjour, veuillez trouver ci-joint notre nouvelle liste de prix pour le mois de décembre.\nN’hésitez pas à nous contacter pour toute commande ou information complémentaire.\nCordialement, le service commercial de la société.';
    expect(looksLikeListing(prose, parseListingText(prose))).toBe(false);
  });
});

describe('parseListingPages (two tables side by side)', () => {
  // Real positions from page 3 of a wholesaler "STOCK DISPONIBLE" PDF:
  // the header, the first product lines of both columns, and the footer.
  const { lines } = parseListingPages(listingPage);
  const get = (start: string) => lines.find((l) => l.name.startsWith(start));

  it('reads both columns with PPA, discount, UG and expiry', () => {
    expect(get('BIPROTENS 5M')).toEqual({
      name: 'BIPROTENS 5M BT/30 COMP.',
      price: 287.6,
      discountPercent: 23.08,
      ugPercent: 30,
      expiryDate: '2030-08-31',
      note: null,
    });
    expect(get('CAPOCARD PLUS')).toMatchObject({
      price: 449.98,
      discountPercent: 50,
      ugPercent: 100,
      expiryDate: '2029-07-31',
    });
  });

  it('joins a name wrapped over two lines', () => {
    expect(get('BISOPROLOL BEKER COMP PELL 5MG')?.name).toBe(
      'BISOPROLOL BEKER COMP PELL 5MG B/30',
    );
    expect(get('CARTEOL LP COLLY. EN SOL. LP 2% FL./3ML')).toMatchObject({
      price: 656.54,
      ugPercent: 0,
    });
  });

  it('ignores the page title and footer', () => {
    expect(lines.some((l) => /page|impression|stock/i.test(l.name))).toBe(
      false,
    );
  });
});
