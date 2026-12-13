import type { ConfigService } from '@nestjs/config';
import { toProduct, VisionReaderService } from './vision-reader.service';

const row = (over: Partial<Parameters<typeof toProduct>[0]> = {}) => ({
  name: 'ATORIN 80MG CP B/30',
  ug_percent: 200,
  discount_percent: null,
  price: null,
  expiry: '02/2028',
  note: null,
  uncertain: false,
  ...over,
});

describe('VisionReaderService', () => {
  const service = (env: Record<string, string>) =>
    new VisionReaderService({
      get: (k: string) => env[k],
    } as unknown as ConfigService);

  it('is off without an API key and on with one', () => {
    expect(service({}).isConfigured()).toBe(false);
    expect(service({ ANTHROPIC_API_KEY: 'sk-ant-test' }).isConfigured()).toBe(
      true,
    );
  });

  it('accepts pictures and PDFs only', () => {
    const f = (originalname: string, mimetype = '') => ({
      buffer: Buffer.alloc(1),
      originalname,
      mimetype,
    });
    expect(VisionReaderService.supports(f('a.jpeg', 'image/jpeg'))).toBe(true);
    expect(VisionReaderService.supports(f('WhatsApp Image.JPEG'))).toBe(true);
    expect(VisionReaderService.supports(f('scan.pdf'))).toBe(true);
    expect(VisionReaderService.supports(f('list.xlsx'))).toBe(false);
  });
});

describe('toProduct', () => {
  it('maps a transcribed row and derives the discount from the UG', () => {
    expect(toProduct(row())).toEqual({
      productName: 'ATORIN 80MG CP B/30',
      description: null,
      unitPrice: null,
      currency: null,
      discountPercent: 66.67,
      quantity: null,
      promoQuantity: null,
      freeQuantity: null,
      ugPercent: 200,
      manufacturer: null,
      expiryDate: '2028-02-29',
    });
  });

  it('keeps a printed 0% UG as 0, not as missing', () => {
    expect(toProduct(row({ ug_percent: 0 }))).toMatchObject({
      ugPercent: 0,
      discountPercent: 0,
    });
  });

  it('derives the UG when only a discount is printed', () => {
    expect(
      toProduct(
        row({ ug_percent: null, discount_percent: 16.67, price: 5627.6 }),
      ),
    ).toMatchObject({
      ugPercent: 20,
      discountPercent: 16.67,
      unitPrice: 5627.6,
    });
  });

  it('flags rows the model was not sure about', () => {
    expect(
      toProduct(row({ uncertain: true, note: 'limité' }))?.description,
    ).toBe('À vérifier / check this line — limité');
  });

  it('drops impossible values and empty names', () => {
    expect(toProduct(row({ ug_percent: 5000 }))?.ugPercent).toBeNull();
    expect(toProduct(row({ expiry: 'n/a' }))?.expiryDate).toBeNull();
    expect(toProduct(row({ name: ' ' }))).toBeNull();
  });
});
