'use client';

import NextTopLoader from 'nextjs-toploader';

/**
 * Global route transition bar — instant feedback on slow internet.
 * nextjs-toploader intercepts pushState/replaceState + anchor clicks so
 * App Router navigations (router.push) trigger the bar without manual startTransition wiring.
 * - showSpinner false: keep header clean, spinner is noisy.
 * - shadow false: subtle.
 * - easing/speed tuned for perceived speed; trickle prevents "stuck" feel.
 */
export function TopLoader() {
  return (
    <NextTopLoader
      color="var(--color-primary)"
      height={3}
      initialPosition={0.08}
      crawlSpeed={180}
      crawl={true}
      showSpinner={false}
      easing="ease"
      speed={200}
      shadow={false}
      zIndex={9999}
    />
  );
}
