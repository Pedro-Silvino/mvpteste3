export const SLOW_AFTER_MS = 60_000;
export const STUCK_AFTER_MS = 180_000;

export type ProcessingState = "normal" | "slow" | "stuck";

// How long the user has been staring at the "building your report" screen decides what we tell them.
export function processingState(elapsedMs: number): ProcessingState {
  if (elapsedMs >= STUCK_AFTER_MS) return "stuck";
  if (elapsedMs >= SLOW_AFTER_MS) return "slow";
  return "normal";
}
