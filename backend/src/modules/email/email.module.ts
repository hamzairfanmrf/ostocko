import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import { ResendProvider } from './providers/resend.provider';
import { ConsoleProvider } from './providers/console.provider';
import { MailpitProvider } from './providers/mailpit.provider';
import type { EmailProvider } from './providers/email-provider.interface';

function providerFactory(config: ConfigService): EmailProvider {
  const driver = config.get<string>('EMAIL_PROVIDER', 'console');

  switch (driver) {
    case 'resend':
      return new ResendProvider(config);
    case 'mailpit':
      return new MailpitProvider(config);
    case 'console':
      return new ConsoleProvider();
    default:
      throw new Error(`Unknown EMAIL_PROVIDER: ${driver}`);
  }
}

@Module({
  providers: [
    {
      provide: 'EMAIL_PROVIDER',
      inject: [ConfigService],
      useFactory: providerFactory,
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
