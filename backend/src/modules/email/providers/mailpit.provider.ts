import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type {
  EmailProvider,
  SendEmailOptions,
} from './email-provider.interface';

@Injectable()
export class MailpitProvider implements EmailProvider {
  private readonly logger = new Logger(MailpitProvider.name);
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('MAILPIT_HOST', 'localhost');
    const port = this.config.get<number>('MAILPIT_PORT', 1025);

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: false,
      ignoreTLS: true,
    });
  }

  getName(): string {
    return 'mailpit';
  }

  async send(options: SendEmailOptions): Promise<void> {
    await this.transporter.sendMail({
      from: options.from,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
      ...(options.replyTo ? { replyTo: options.replyTo } : {}),
      ...(options.headers ? { headers: options.headers } : {}),
    });

    this.logger.log(`Email sent to ${options.to} via Mailpit`);
  }
}
