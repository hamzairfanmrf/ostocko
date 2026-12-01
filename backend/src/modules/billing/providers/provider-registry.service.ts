import { Injectable } from '@nestjs/common';
import { BillingProvider } from './billing-provider.abstract';
import { PaddleProvider } from './paddle.provider';

export type KnownProviderKey = 'paddle';

/**
 * Resolves the wired provider implementations by their stable provider key.
 * Application code goes through this registry (or the abstraction) so it
 * never depends on Paddle (or any future provider) classes directly.
 */
@Injectable()
export class ProviderRegistryService {
  private readonly providers: BillingProvider[] = [];

  constructor(paddle: PaddleProvider) {
    this.providers = [paddle];
  }

  resolve(providerKey: string): BillingProvider | null {
    return this.providers.find((p) => p.providerKey === providerKey) ?? null;
  }

  isKnown(providerKey: string): boolean {
    return this.providers.some((p) => p.providerKey === providerKey);
  }

  knownKeys(): string[] {
    return this.providers.map((p) => p.providerKey);
  }
}
