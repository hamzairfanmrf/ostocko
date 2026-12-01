import { ConfigService } from '@nestjs/config';
import { AiClientService, extractJsonArray } from './ai-client.service';

function service() {
  const values: Record<string, string> = {
    AI_SERVICE_URL: 'http://ai.local',
    AI_SERVICE_API_KEY: 'k',
    MAIN_PROMPT_SLUG: 'slug',
  };
  return new AiClientService({
    get: (k: string) => values[k],
  } as unknown as ConfigService);
}

function reply(content: string) {
  return {
    ok: true,
    json: () =>
      Promise.resolve({
        id: '1',
        provider: 'p',
        model: 'm',
        content,
        finish_reason: 'stop',
        usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
      }),
  } as unknown as Response;
}

describe('extractJsonArray', () => {
  it('handles bare, fenced, prose-wrapped and object-wrapped arrays', () => {
    expect(extractJsonArray('[{"productName":"A"}]')).toHaveLength(1);
    expect(
      extractJsonArray('```json\n[{"productName":"A"}]\n```'),
    ).toHaveLength(1);
    expect(
      extractJsonArray(
        'Here are the products:\n[{"productName":"A"},{"productName":"B"}]\nDone.',
      ),
    ).toHaveLength(2);
    expect(extractJsonArray('{"products":[{"productName":"A"}]}')).toHaveLength(
      1,
    );
    expect(extractJsonArray('I could not read this document.')).toBeNull();
  });
});

describe('AiClientService.parseProducts', () => {
  it('parses French-formatted prices and alternate field names', () => {
    const products = service().parseProducts(
      JSON.stringify([
        {
          name: 'Paracétamol 500mg',
          price: '1 250,00',
          currency: 'DA',
          expiryDate: '30/06/2028',
        },
        { productName: 'Amoxicilline', unitPrice: 890.5 },
        { description: 'no name — skipped' },
      ]),
    );
    expect(products).toHaveLength(2);
    expect(products[0]).toMatchObject({
      productName: 'Paracétamol 500mg',
      unitPrice: 1250,
      currency: 'DA',
      expiryDate: '2028-06-30',
    });
    expect(products[1].unitPrice).toBe(890.5);
  });
});

describe('AiClientService.extractProductsFromText', () => {
  const fetchSpy = jest.spyOn(global, 'fetch');
  afterEach(() => fetchSpy.mockReset());
  afterAll(() => fetchSpy.mockRestore());

  const twoChunks = Array.from({ length: 120 }, (_, i) => `Line ${i}`).join(
    '\n',
  );

  it('skips an unparseable chunk instead of failing the whole catalog', async () => {
    fetchSpy
      .mockResolvedValueOnce(
        reply('[{"productName":"Doliprane","unitPrice":320}]'),
      )
      .mockResolvedValueOnce(reply('Sorry, I cannot help with that.'));
    const products = await service().extractProductsFromText(twoChunks);
    expect(products.map((p) => p.productName)).toEqual(['Doliprane']);
  });

  it('fails when every chunk is unparseable', async () => {
    fetchSpy
      .mockResolvedValueOnce(reply('nope'))
      .mockResolvedValueOnce(reply('still nope'));
    await expect(
      service().extractProductsFromText(twoChunks),
    ).rejects.toThrow();
  });

  it('reports "not configured" without calling the network', async () => {
    const unconfigured = new AiClientService({
      get: () => undefined,
    } as unknown as ConfigService);
    await expect(unconfigured.extractProductsFromText('x\ny')).rejects.toThrow(
      /not configured/,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
