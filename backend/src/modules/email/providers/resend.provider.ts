import { Injectable, Logger } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import type {
  EmailProvider,
  SendEmailOptions,
} from './email-provider.interface';

@Injectable()
export class ResendProvider implements EmailProvider {
  private readonly logger = new Logger(ResendProvider.name);
  private readonly resend: Resend;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get<string>('RESEND_API_KEY');
    if (!apiKey) {
      throw new Error('RESEND_API_KEY is not configured');
    }
    this.resend = new Resend(apiKey);
  }

  getName(): string {
    return 'resend';
  }

  async send(options: SendEmailOptions): Promise<void> {
    const { error } = await this.resend.emails.send({
      from: options.from,
      to: [options.to],
      subject: options.subject,
      html: options.html,
      text: options.text,
      ...(options.replyTo ? { replyTo: options.replyTo } : {}),
      ...(options.headers ? { headers: options.headers } : {}),
      ...(options.tags ? { tags: options.tags } : {}),
    });

    if (error) {
      this.logger.error(`Resend send failed: ${JSON.stringify(error)}`);
      raise('EMAIL_SEND_FAILED');
    }
  }
}
