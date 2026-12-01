import { ConsoleProvider } from './console.provider';

describe('ConsoleProvider', () => {
  let provider: ConsoleProvider;
  let logSpy: jest.SpyInstance;

  beforeEach(() => {
    provider = new ConsoleProvider();
    // Silence NestJS Logger output during tests
    logSpy = jest.spyOn(provider['logger'], 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  it('returns "console" as name', () => {
    expect(provider.getName()).toBe('console');
  });

  it('logs email details and resolves', async () => {
    const options = {
      from: 'Platform <noreply@test.com>',
      to: 'test@example.com',
      subject: 'Hello',
      html: '<p>Hello World</p>',
    };

    await expect(provider.send(options)).resolves.toBeUndefined();
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('EMAIL'));
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('test@example.com'),
    );
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Hello'));
  });

  it('logs the HTML body', async () => {
    const options = {
      from: 'Platform <noreply@test.com>',
      to: 'a@b.com',
      subject: 'Test',
      html: '<strong>Test body</strong>',
    };

    await provider.send(options);
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining('<strong>Test body</strong>'),
    );
  });
});
