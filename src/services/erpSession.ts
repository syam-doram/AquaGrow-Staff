import { useEffect, useState } from 'react';

const EXPIRY_KEY = 'aquagrow_staff_idle_expiry';
const storage = localStorage;
const WAIT_MS = 5 * 60_000;
let lastInteraction = Date.now();
const onInteraction = (event: Event) => { if (event.isTrusted) lastInteraction = Date.now(); };
if (typeof window !== 'undefined') {
  for (const event of ['pointerdown', 'keydown', 'input', 'touchstart']) {
    window.addEventListener(event, onInteraction, { passive: true });
  }
}

export const sessionActivityHeaders = (): Record<string, string> =>
  Date.now() - lastInteraction <= 60_000 ? { 'X-ERP-Activity': '1' } : {};

export function updateSessionExpiry(value?: string | null) {
  if (!value || !Number.isFinite(Date.parse(value))) return;
  const existing = storage.getItem(EXPIRY_KEY);
  // Out-of-order responses must not shorten an already-renewed session.
  if (!existing || Date.parse(value) > Date.parse(existing)) storage.setItem(EXPIRY_KEY, value);
}
export const clearSessionExpiry = () => storage.removeItem(EXPIRY_KEY);
export function remainingSessionMs(): number | null {
  const expiry = storage.getItem(EXPIRY_KEY);
  return expiry ? Date.parse(expiry) - Date.now() : null;
}
export function useErpIdleWarning(active: boolean, expire: () => void) {
  const [remaining, setRemaining] = useState<number | null>(null);
  useEffect(() => {
    if (!active) { setRemaining(null); return; }
    const check = () => {
      const left = remainingSessionMs();
      if (left !== null && left <= 0) { expire(); return; }
      setRemaining(left !== null && left <= WAIT_MS ? left : null);
    };
    check();
    const timer = window.setInterval(check, 1000);
    window.addEventListener('visibilitychange', check);
    window.addEventListener('storage', check);
    return () => { window.clearInterval(timer); window.removeEventListener('visibilitychange', check); window.removeEventListener('storage', check); };
  }, [active, expire]);
  return remaining;
}
