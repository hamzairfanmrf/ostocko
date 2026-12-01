import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { raise } from '@/common/errors/app-errors';

export interface OcrAsyncResponse {
  requestId: string;
  status: 'queued';
}

export interface OcrWebhookPayload {
  request_id: string;
  status: 'completed' | 'failed';
  result?: {
    text: string;
    pages: { page_number: number; text: string; confidence: number }[];
    tables: { id: string; rows: string[][]; page_number: number }[];
    layout: { type: string; text: string | null; page_number: number }[];
  };
  error?: { code: string; message: string };
}

@Injectable()
export class OcrClientService {
  private readonly logger = new Logger(OcrClientService.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly backendUrl: string;

  private readonly ocrTimeoutMs: number;

  constructor(config: ConfigService) {
    this.baseUrl = config.getOrThrow<string>('OCR_SERVICE_URL');
    this.apiKey = config.getOrThrow<string>('OCR_SERVICE_API_KEY').trim();
    this.backendUrl = config.getOrThrow<string>('BACKEND_URL');
    const raw = config.get<string>('OCR_TIMEOUT_MS');
    const parsed = raw ? Number(raw) : 30_000;
    this.ocrTimeoutMs = Number.isFinite(parsed) && parsed > 0 ? parsed : 30_000;

    const masked =
      this.apiKey.length > 8
        ? this.apiKey.slice(0, 4) + '***' + this.apiKey.slice(-4)
        : '(too-short)';
    this.logger.log(
      `OCR client initialized: url=${this.baseUrl}, key=${masked}, timeout=${this.ocrTimeoutMs}ms`,
    );
  }

  async submitAsync(
    fileBase64: string,
    _fileName: string,
    _mimeType: string,
    webhookPath = '/api/ocr-webhook',
  ): Promise<OcrAsyncResponse> {
    const webhookUrl = `${this.backendUrl}${webhookPath}`;

    const body: Record<string, unknown> = {
      mode: 'async',
      document: {
        source: 'base64',
        value: fileBase64,
      },
      options: {
        document_type: 'catalog',
      },
      webhook_url: webhookUrl,
    };

    const requestHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.apiKey}`,
    };

    console.log('--- OCR REQUEST ---');
    console.log(`URL: ${this.baseUrl}/ocr/process`);
    console.log(`Auth: Bearer ${this.apiKey}`);
    console.log('Body keys:', Object.keys(body));

    this.logger.log(
      `Submitting OCR async request to ${this.baseUrl}/ocr/process`,
    );

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.ocrTimeoutMs);

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/ocr/process`, {
        method: 'POST',
        headers: requestHeaders,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timeout);
      const isTimeout =
        err instanceof Error &&
        (err.name === 'AbortError' || err.name === 'TimeoutError');
      if (isTimeout) {
        this.logger.error(`OCR service timed out after ${this.ocrTimeoutMs}ms`);
        raise('OCR_SERVICE_ERROR', {
          message: `OCR service timed out after ${this.ocrTimeoutMs / 1000}s. Please retry.`,
          details: { reason: 'timeout', timeoutMs: this.ocrTimeoutMs },
        });
      }
      const msg = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`OCR service network error: ${msg}`);
      raise('OCR_SERVICE_ERROR', { details: { reason: 'network' } });
    }
    clearTimeout(timeout);

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const truncated = errorText.slice(0, 500);
      console.log('--- OCR RESPONSE (ERROR) ---');
      console.log(`Status: ${response.status}`);
      console.log(`Body: ${truncated}`);
      this.logger.error(`OCR service error (${response.status}): ${truncated}`);
      raise('OCR_SERVICE_ERROR', {
        details: { status: response.status },
      });
    }

    const data = (await response.json()) as {
      request_id: string;
      status: string;
    };

    this.logger.log(`OCR request submitted: ${data.request_id}`);

    return {
      requestId: data.request_id,
      status: 'queued',
    };
  }
}
