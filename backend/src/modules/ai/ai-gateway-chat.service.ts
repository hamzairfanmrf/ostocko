import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { raise } from '@/common/errors/app-errors';

interface ChatResponse {
  content?: string;
  model?: string;
  usage?: { total_tokens?: number };
}

/**
 * Minimal client for the Xupyter AI Gateway's prompt-based chat endpoint
 * (POST /v1/chat with a registered prompt slug). Optional: when the gateway
 * isn't configured, `isConfigured()` is false and calls fail with a clear
 * "not configured" error instead of a network error.
 */
@Injectable()
export class AiGatewayChatService {
  private readonly logger = new Logger(AiGatewayChatService.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(private readonly config: ConfigService) {
    this.baseUrl = (config.get<string>('AI_SERVICE_URL') ?? '').trim();
    this.apiKey = (config.get<string>('AI_SERVICE_API_KEY') ?? '').trim();
    const raw = Number(config.get<string>('AI_TIMEOUT_MS'));
    this.timeoutMs = Number.isFinite(raw) && raw > 0 ? raw : 45_000;
  }

  isConfigured(): boolean {
    return Boolean(this.baseUrl && this.apiKey);
  }

  /** Resolves a prompt slug from an env key, with a default. */
  slug(envKey: string, fallback: string): string {
    return (this.config.get<string>(envKey) ?? '').trim() || fallback;
  }

  async chat(
    promptSlug: string,
    data: Record<string, string>,
    maxTokens = 1024,
  ): Promise<string> {
    if (!this.isConfigured()) {
      raise('AI_SERVICE_ERROR', {
        message:
          'AI features are not available: the AI gateway is not configured.',
        details: { reason: 'not_configured' },
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/v1/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          prompt_slug: promptSlug,
          data,
          max_tokens: maxTokens,
        }),
        signal: controller.signal,
      });
    } catch (err) {
      const timeout = err instanceof Error && err.name === 'AbortError';
      this.logger.error(
        `AI gateway ${timeout ? 'timed out' : 'unreachable'} (${promptSlug})`,
      );
      raise('AI_SERVICE_ERROR', {
        details: { reason: timeout ? 'timeout' : 'network' },
      });
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      const body = (await response.text().catch(() => '')).slice(0, 300);
      this.logger.error(
        `AI gateway ${response.status} (${promptSlug}): ${body}`,
      );
      raise('AI_SERVICE_ERROR', { details: { status: response.status } });
    }

    const json = (await response.json()) as ChatResponse;
    const content = json.content?.trim();
    if (!content) {
      raise('AI_SERVICE_ERROR', { details: { reason: 'empty_content' } });
    }
    this.logger.debug(
      `AI gateway ${promptSlug}: model=${json.model ?? '?'} tokens=${json.usage?.total_tokens ?? '?'}`,
    );
    return content;
  }
}
