import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import {
  OcrWebhookController,
  signaturesMatch,
} from './ocr-webhook.controller';
import type { CatalogImportService } from './catalog-import.service';

const SECRET = 'test-webhook-secret-0123456789';

function sign(ts: number, requestId: string, body: string, secret = SECRET) {
  return createHmac('sha256', secret)
    .update(`${ts}:${requestId}:${body}`)
    .digest('hex');
}

function mockRes() {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

function build(secret: string | undefined) {
  const catalogService = {
    processOcrResult: jest.fn().mockResolvedValue(undefined),
    processOcrFailure: jest.fn().mockResolvedValue(undefined),
  };
  const config = { get: jest.fn(() => secret) } as unknown as ConfigService;
  const controller = new OcrWebhookController(
    config,
    catalogService as unknown as CatalogImportService,
  );
  return { controller, catalogService };
}

function call(
  controller: OcrWebhookController,
  headers: Record<string, string>,
  payload: unknown,
) {
  const body = JSON.stringify(payload);
  const res = mockRes();
  controller.handleWebhook(
    { headers, body: payload } as unknown as Request,
    res as unknown as Response,
    Buffer.from(body),
  );
  return res;
}

describe('OcrWebhookController', () => {
  const payload = {
    request_id: 'req-1',
    status: 'completed',
    result: { text: 'x', pages: [], tables: [], layout: [] },
  };
  const body = JSON.stringify(payload);

  it('accepts a correctly signed webhook and processes it', () => {
    const { controller, catalogService } = build(SECRET);
    const ts = Math.floor(Date.now() / 1000);
    const res = call(
      controller,
      {
        'x-ocr-signature': sign(ts, 'req-1', body),
        'x-ocr-request-id': 'req-1',
        'x-ocr-timestamp': String(ts),
      },
      payload,
    );
    expect(res.statusCode).toBe(200);
    expect(catalogService.processOcrResult).toHaveBeenCalledWith(
      'req-1',
      payload.result,
    );
  });

  it('rejects a forged signature without processing', () => {
    const { controller, catalogService } = build(SECRET);
    const ts = Math.floor(Date.now() / 1000);
    const res = call(
      controller,
      {
        'x-ocr-signature': sign(ts, 'req-1', body, 'attacker-secret'),
        'x-ocr-request-id': 'req-1',
        'x-ocr-timestamp': String(ts),
      },
      payload,
    );
    expect(res.statusCode).toBe(401);
    expect(catalogService.processOcrResult).not.toHaveBeenCalled();
  });

  it('rejects a replayed (stale) webhook', () => {
    const { controller, catalogService } = build(SECRET);
    const ts = Math.floor(Date.now() / 1000) - 3600;
    const res = call(
      controller,
      {
        'x-ocr-signature': sign(ts, 'req-1', body),
        'x-ocr-request-id': 'req-1',
        'x-ocr-timestamp': String(ts),
      },
      payload,
    );
    expect(res.statusCode).toBe(401);
    expect(catalogService.processOcrResult).not.toHaveBeenCalled();
  });

  it('refuses all webhooks when no secret is configured', () => {
    const { controller, catalogService } = build(undefined);
    const ts = Math.floor(Date.now() / 1000);
    const res = call(
      controller,
      {
        'x-ocr-signature': sign(ts, 'req-1', body),
        'x-ocr-request-id': 'req-1',
        'x-ocr-timestamp': String(ts),
      },
      payload,
    );
    expect(res.statusCode).toBe(503);
    expect(catalogService.processOcrResult).not.toHaveBeenCalled();
  });
});

describe('signaturesMatch', () => {
  const expected = 'ab'.repeat(32);
  it('matches identical hex, case-insensitively and with sha256= prefix', () => {
    expect(signaturesMatch(expected, expected)).toBe(true);
    expect(signaturesMatch(`sha256=${expected.toUpperCase()}`, expected)).toBe(
      true,
    );
  });
  it('rejects different length, non-hex, or different values', () => {
    expect(signaturesMatch('abcd', expected)).toBe(false);
    expect(signaturesMatch('zz'.repeat(32), expected)).toBe(false);
    expect(signaturesMatch('cd'.repeat(32), expected)).toBe(false);
  });
});
