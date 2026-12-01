'use client';

import { useCallback, useEffect, useState } from 'react';

/** Countdown that disables a "resend" action. Pass the server-provided wait
 * (WhatsApp-style escalating cooldown) to {@link start} when known. */
export function useResendCooldown(initialSeconds = 60) {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const start = useCallback(
    (seconds?: number) =>
      setSecondsLeft(Math.max(0, Math.floor(seconds ?? initialSeconds))),
    [initialSeconds],
  );

  return { secondsLeft, isActive: secondsLeft > 0, start };
}