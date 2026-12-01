import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { raise } from '@/common/errors/app-errors';

interface AiGatewayErrorResponse {
  error?: { code?: string; detail?: string };
  detail?: Array<{ msg?: string }>;
}

export interface AiPromptResponse {
  id: string;
  slug: string;
  name: string;
  description?: string;
  system_prompt?: string;
  user_prompt: string;
  output_type: string;
  output_schema?: string;
  temperature?: number | null;
  model?: string | null;
  provider?: string | null;
  placeholders: string[];
  created_at: string;
}

@Injectable()
export class AiGatewayService {
  private readonly logger = new Logger(AiGatewayService.name);
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly classificationSlug: string;

  constructor(config: ConfigService) {
    this.baseUrl = (config.get<string>('AI_SERVICE_URL') ?? '').trim();
    this.apiKey = (config.get<string>('AI_SERVICE_API_KEY') ?? '').trim();
    this.classificationSlug = (
      config.get<string>('CLASSIFICATION_PROMPT_SLUG') ?? ''
    ).trim();
  }

  async getClassification(): Promise<AiPromptResponse> {
    return this.request<AiPromptResponse>(
      'GET',
      `/v1/prompts/${encodeURIComponent(this.classificationSlug)}`,
    );
  }

  async upsertClassification(content: string): Promise<AiPromptResponse> {
    const existing = await this.tryGetClassification();
    if (existing) {
      return this.request<AiPromptResponse>(
        'PUT',
        `/v1/prompts/${encodeURIComponent(this.classificationSlug)}`,
        { system_prompt: content },
      );
    }
    return this.request<AiPromptResponse>('POST', '/v1/prompts', {
      slug: this.classificationSlug,
      name: 'Classification Instructions',
      description:
        'Classification training examples and instructions for the AI',
      user_prompt: content,
      output_type: 'text',
    });
  }

  private async tryGetClassification(): Promise<AiPromptResponse | null> {
    try {
      return await this.getClassification();
    } catch {
      return null;
    }
  }

  private async request<T>(
    method: string,
    path: string,
    reqBody?: unknown,
  ): Promise<T> {
    if (!this.baseUrl || !this.apiKey || !this.classificationSlug) {
      raise('AI_SERVICE_ERROR', {
        message: 'The AI gateway is not configured.',
        details: { reason: 'not_configured' },
      });
    }
    const url = `${this.baseUrl}${path}`;

    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        ...(reqBody ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(reqBody ? { body: JSON.stringify(reqBody) } : {}),
    });

    if (response.status === 204) return undefined as T;

    const body: unknown = await response.json().catch(() => null);
    const errorBody = body as AiGatewayErrorResponse | null;

    if (!response.ok) {
      const detail =
        errorBody?.error?.detail ??
        (Array.isArray(errorBody?.detail)
          ? errorBody?.detail[0]?.msg
          : undefined) ??
        `AI Gateway error (${response.status})`;
      this.logger.error(`AI Gateway ${method} ${path} failed: ${detail}`);

      if (response.status === 404) raise('PROMPT_NOT_FOUND');
      if (response.status === 409) raise('PROMPT_SLUG_EXISTS');
      raise('AI_GATEWAY_ERROR');
    }

    return body as T;
  }
}
