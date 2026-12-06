import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

/** The current time, refreshed every `ms`. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/**
 * Run `fn` now and every `ms` while `enabled` and the app is in the foreground.
 * A run never overlaps the one before it; failures are logged and the next tick tries again.
 */
export function usePolling(fn: () => Promise<unknown>, ms: number, enabled = true) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let running = false;
    const tick = async () => {
      if (stopped || running) return;
      clearTimeout(timer);
      running = true;
      if (AppState.currentState !== 'background') {
        try {
          await ref.current();
        } catch (e) {
          console.warn('[peek] sync failed', e);
        }
      }
      running = false;
      if (!stopped) timer = setTimeout(tick, ms);
    };
    void tick();
    // Catch up as soon as the app comes back to the foreground.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void tick();
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      sub.remove();
    };
  }, [ms, enabled]);
}
