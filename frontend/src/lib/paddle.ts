'use client';

import { env } from '@/env';

declare global {
  interface Window {
    Paddle?: {
      Environment: {
        set: (environment: 'sandbox' | 'production') => void;
      };
      Initialize: (options: {
        token: string;
        eventCallback?: (event: { name: string; data: unknown }) => void;
      }) => Promise<void>;
      Checkout: {
        open: (options: { transactionId?: string; settings?: object }) => Promise<void>;
      };
    };
  }
}

type PaddleEventName = 'checkout.completed' | 'checkout.closed';

const eventHandlers = new Map<PaddleEventName, Set<() => void>>();

let initializePromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector('script[src*="paddle.js"]')) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Paddle.js'));
    document.head.appendChild(script);
  });
}

export function initializePaddle(): Promise<void> {
  if (!initializePromise) {
    initializePromise = (async () => {
      if (!env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN) {
        throw new Error('Online payment is not configured yet.');
      }
      await loadScript();
      if (!window.Paddle) {
        throw new Error('Paddle.js failed to initialize');
      }
      window.Paddle.Environment.set(env.NEXT_PUBLIC_PADDLE_ENVIRONMENT);
      await window.Paddle.Initialize({
        token: env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN,
        eventCallback: (event) => {
          const handlers = eventHandlers.get(event.name as PaddleEventName);
          handlers?.forEach((handler) => handler());
        },
      });
    })();
  }
  return initializePromise;
}

export async function openPaddleCheckout(transactionId: string): Promise<void> {
  await initializePaddle();
  await window.Paddle!.Checkout.open({
    transactionId,
    settings: {
      displayMode: 'overlay',
      theme: 'light',
    },
  });
}

export function onPaddleEvent(
  eventName: PaddleEventName,
  handler: () => void,
): () => void {
  const handlers = eventHandlers.get(eventName) ?? new Set<() => void>();
  handlers.add(handler);
  eventHandlers.set(eventName, handlers);
  return () => {
    handlers.delete(handler);
  };
}
