// Keeps Tab inside an open dialog. Pure on purpose: the DOM wiring is in app/_components/use-focus-trap.ts.

// Where Tab (or Shift+Tab) must go, or null when the browser's own move is fine.
export function trapTarget<T>(shift: boolean, items: T[], active: T | null): T | null {
  if (items.length === 0) return null;
  const first = items[0];
  const last = items[items.length - 1];
  if (!active || !items.includes(active)) return shift ? last : first; // focus escaped: pull it back in
  if (shift && active === first) return last;
  if (!shift && active === last) return first;
  return null;
}

export const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
