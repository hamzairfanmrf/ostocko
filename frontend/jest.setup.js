import '@testing-library/jest-dom';

// Next.js injects NEXT_PUBLIC_COUNTRIES at build time (next.config.ts `env`).
// Mirror that for tests so components reading COUNTRIES see real data.
if (!process.env.NEXT_PUBLIC_COUNTRIES) {
  const { getCountries } = require('@xupytersolutions/common');
  process.env.NEXT_PUBLIC_COUNTRIES = JSON.stringify(
    getCountries().map((c) => ({ code: c.code, name: c.name, callingCode: c.callingCode })),
  );
}

// jsdom has no IntersectionObserver (used by the combobox's lazy list).
if (typeof window !== 'undefined' && !('IntersectionObserver' in window)) {
  class IntersectionObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  window.IntersectionObserver = IntersectionObserverStub;
  global.IntersectionObserver = IntersectionObserverStub;
}
