export interface SendEmailOptions {
  from: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
  /** Optional Reply-To header. */
  replyTo?: string;
  /** Additional RFC headers (e.g. List-Unsubscribe). Keys are header names. */
  headers?: Record<string, string>;
  /** Provider tags for analytics / tracking. */
  tags?: Array<{ name: string; value: string }>;
}

export interface EmailProvider {
  send(options: SendEmailOptions): Promise<void>;
  getName(): string;
}
