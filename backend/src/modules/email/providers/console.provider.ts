import { Logger } from '@nestjs/common';
import type {
  EmailProvider,
  SendEmailOptions,
} from './email-provider.interface';

export class ConsoleProvider implements EmailProvider {
  private readonly logger = new Logger(ConsoleProvider.name);

  getName(): string {
    return 'console';
  }

  send(options: SendEmailOptions): Promise<void> {
    this.logger.log(`\n========== EMAIL ==========`);
    this.logger.log(`From:    ${options.from}`);
    this.logger.log(`To:      ${options.to}`);
    if (options.replyTo) this.logger.log(`ReplyTo: ${options.replyTo}`);
    this.logger.log(`Subject: ${options.subject}`);
    if (options.headers)
      this.logger.log(`Headers: ${JSON.stringify(options.headers)}`);
    this.logger.log(`Body:\n${options.html}`);
    this.logger.log(`============================\n`);
    return Promise.resolve();
  }
}
