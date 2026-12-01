import { ResendProvider } from './resend.provider';
import { ConfigService } from '@nestjs/config';

// Mock the Resend SDK
const mockEmailsSend = jest.fn();
jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({
    emails: { send: mockEmailsSend },
  })),
}));

describe('ResendProvider', () => {
  let provider: ResendProvider;
  let logSpy: jest.SpyInstance;

  function makeConfig(overrides: Record<string, any> = {}): ConfigService {
    return {
      get: jest.fn((key: string, fallback?: any) => {
        const values: Record<string, any> = {
          RESEND_API_KEY: 'test-api-key',
          ...overrides,
        };
        return key in values ? values[key] : fallback;
      }),
    } as unknown as ConfigService;
  }

  beforeEach(() => {
    mockEmailsSend.mockReset();
    const config = makeConfig();
    provider = new ResendProvider(config);
    logSpy = jest.spyOn(provider['logger'], 'log').mockImplementation(() => {});
    jest.spyOn(provider['logger'], 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('throws when RESEND_API_KEY is not configured', () => {
    const config = makeConfig({ RESEND_API_KEY: undefined });
    expect(() => new ResendProvider(config)).toThrow(
      'RESEND_API_KEY is not configured',
    );
  });

  it('returns "resend" as name', () => {
    expect(provider.getName()).toBe('resend');
  });

  it('sends email via Resend SDK successfully', async () => {
    mockEmailsSend.mockResolvedValue({ data: { id: 'email-id' }, error: null });

    const options = {
      from: 'Platform <noreply@test.com>',
      to: 'user@test.com',
      subject: 'Test Subject',
      html: '<p>Hello</p>',
      text: 'Hello',
    };

    await expect(provider.send(options)).resolves.toBeUndefined();

    expect(mockEmailsSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Platform <noreply@test.com>',
        to: ['user@test.com'],
        subject: 'Test Subject',
        html: '<p>Hello</p>',
        text: 'Hello',
      }),
    );
  });

  it('raises EMAIL_SEND_FAILED when Resend returns an error', async () => {
    mockEmailsSend.mockResolvedValue({
      data: null,
      error: { message: 'Invalid API key', name: 'validation_error' },
    });

    await expect(
      provider.send({
        from: 'noreply@test.com',
        to: 'u@test.com',
        subject: 'Test',
        html: '<p>hi</p>',
      }),
    ).rejects.toThrow();
  });
});
