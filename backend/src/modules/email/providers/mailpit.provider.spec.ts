import { MailpitProvider } from './mailpit.provider';
import { ConfigService } from '@nestjs/config';

// Mock nodemailer
jest.mock('nodemailer', () => ({
  createTransport: jest.fn().mockReturnValue({
    sendMail: jest.fn().mockResolvedValue({ messageId: 'test-id' }),
  }),
}));

import * as nodemailer from 'nodemailer';

describe('MailpitProvider', () => {
  let provider: MailpitProvider;
  let mockTransport: { sendMail: jest.Mock };
  let logSpy: jest.SpyInstance;

  function makeConfig(overrides: Record<string, any> = {}): ConfigService {
    return {
      get: jest.fn((key: string, fallback?: any) => {
        const values: Record<string, any> = {
          MAILPIT_HOST: 'localhost',
          MAILPIT_PORT: 1025,
          ...overrides,
        };
        return key in values ? values[key] : fallback;
      }),
    } as unknown as ConfigService;
  }

  beforeEach(() => {
    // Reset the mock to get a fresh transport each time
    (nodemailer.createTransport as jest.Mock).mockReturnValue({
      sendMail: jest.fn().mockResolvedValue({ messageId: 'msg-id' }),
    });

    const config = makeConfig();
    provider = new MailpitProvider(config);

    // Get the transport mock from the newly created provider
    mockTransport = (nodemailer.createTransport as jest.Mock).mock.results[
      (nodemailer.createTransport as jest.Mock).mock.results.length - 1
    ].value;

    logSpy = jest.spyOn(provider['logger'], 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('returns "mailpit" as name', () => {
    expect(provider.getName()).toBe('mailpit');
  });

  it('sends email via nodemailer transporter', async () => {
    const options = {
      from: 'Platform <noreply@test.com>',
      to: 'user@test.com',
      subject: 'Test Subject',
      html: '<p>Hello</p>',
      text: 'Hello',
    };

    await provider.send(options);

    expect(mockTransport.sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Platform <noreply@test.com>',
        to: 'user@test.com',
        subject: 'Test Subject',
        html: '<p>Hello</p>',
        text: 'Hello',
      }),
    );
  });

  it('logs success after sending', async () => {
    await provider.send({
      from: 'Platform <noreply@test.com>',
      to: 'user@test.com',
      subject: 'Test',
      html: '<p>Hi</p>',
    });

    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('user@test.com'),
    );
  });

  it('creates transporter with configured host and port', () => {
    const config = makeConfig({
      MAILPIT_HOST: 'mailpit.local',
      MAILPIT_PORT: 2025,
    });
    new MailpitProvider(config);
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'mailpit.local',
        port: 2025,
      }),
    );
  });
});
