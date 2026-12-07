import { describe, expect, it } from "vitest";
import { processingState, SLOW_AFTER_MS, STUCK_AFTER_MS } from "./processing";

describe("processingState", () => {
  it("is normal while the report is being built", () => {
    expect(processingState(0)).toBe("normal");
    expect(processingState(SLOW_AFTER_MS - 1)).toBe("normal");
  });
  it("warns after a minute", () => {
    expect(processingState(SLOW_AFTER_MS)).toBe("slow");
    expect(processingState(STUCK_AFTER_MS - 1)).toBe("slow");
  });
  it("asks the user to contact the team after a few minutes", () => {
    expect(processingState(STUCK_AFTER_MS)).toBe("stuck");
  });
});

import {
  CHECKS,
  PHASES,
  TIMELINE_MS,
  TIPS,
  checksDoneAt,
  currentPhaseAt,
  progressAt,
  shouldRevealDashboard,
  tipIndexAt,
} from "./processing";

describe("report-building timeline", () => {
  it("lasts long enough to feel like real work but not long enough to bore (12 to 20 seconds)", () => {
    expect(TIMELINE_MS).toBeGreaterThanOrEqual(12_000);
    expect(TIMELINE_MS).toBeLessThanOrEqual(20_000);
  });

  it("groups every check in a phase and every phase has checks", () => {
    expect(PHASES.length).toBeGreaterThanOrEqual(4);
    for (const p of PHASES) expect(CHECKS.filter((c) => c.phase === p.id).length).toBeGreaterThan(0);
    for (const c of CHECKS) expect(PHASES.some((p) => p.id === c.phase)).toBe(true);
  });

  it("explains each check in plain words, with no empty text", () => {
    for (const c of CHECKS) {
      expect(c.label.length).toBeGreaterThan(8);
      expect(c.why.length).toBeGreaterThan(15);
    }
  });

  it("never uses the words the brand rules forbid (CLAUDE.md section 5)", () => {
    const all = [...CHECKS.flatMap((c) => [c.label, c.why]), ...PHASES.flatMap((p) => [p.title, p.subtitle]), ...TIPS].join(" ").toLowerCase();
    for (const banned of ["empresa segura", "100% seguro", "risco zero", "certificação", "garantia", "blindagem"]) {
      expect(all).not.toContain(banned);
    }
  });

  it("starts with nothing done and ends with every check done", () => {
    expect(checksDoneAt(0)).toBe(0);
    expect(checksDoneAt(TIMELINE_MS)).toBe(CHECKS.length);
    expect(checksDoneAt(TIMELINE_MS * 3)).toBe(CHECKS.length);
  });

  it("only moves forward as time passes", () => {
    let last = 0;
    for (let t = 0; t <= TIMELINE_MS; t += 250) {
      const n = checksDoneAt(t);
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
  });

  it("follows the phase of the check being done", () => {
    expect(currentPhaseAt(0)).toBe(CHECKS[0].phase);
    expect(currentPhaseAt(TIMELINE_MS)).toBe(CHECKS[CHECKS.length - 1].phase);
  });

  it("holds the bar under 100% while the real report is not ready, so the screen never lies", () => {
    expect(progressAt(0, false)).toBe(0);
    expect(progressAt(TIMELINE_MS, false)).toBeLessThanOrEqual(95);
    expect(progressAt(TIMELINE_MS * 5, false)).toBeLessThanOrEqual(95);
    expect(progressAt(TIMELINE_MS, true)).toBe(100);
  });

  it("rotates the tips on a fixed beat", () => {
    expect(TIPS.length).toBeGreaterThanOrEqual(4);
    expect(tipIndexAt(0)).toBe(0);
    expect(tipIndexAt(5_000)).toBe(1);
    expect(tipIndexAt(5_000 * TIPS.length)).toBe(0);
  });
});

describe("shouldRevealDashboard", () => {
  it("shows the dashboard straight away on a normal visit (report was already ready)", () => {
    expect(shouldRevealDashboard({ ready: true, wasWaiting: false, animationDone: false })).toBe(true);
  });
  it("keeps the animation going until it finishes, even if the report is ready earlier", () => {
    expect(shouldRevealDashboard({ ready: true, wasWaiting: true, animationDone: false })).toBe(false);
    expect(shouldRevealDashboard({ ready: true, wasWaiting: true, animationDone: true })).toBe(true);
  });
  it("never reveals before the real report exists", () => {
    expect(shouldRevealDashboard({ ready: false, wasWaiting: true, animationDone: true })).toBe(false);
    expect(shouldRevealDashboard({ ready: false, wasWaiting: false, animationDone: true })).toBe(false);
  });
});

import { SCAN_WAIT_LIMIT_MS, scanGateOpen } from "./processing";

describe("public check gate", () => {
  const now = new Date("2026-11-23T12:00:00Z").getTime();
  const at = (msAgo: number) => new Date(now - msAgo).toISOString();

  it("opens as soon as the public check exists", () => {
    expect(scanGateOpen({ hasScan: true, completedAt: at(1000), now })).toBe(true);
  });

  it("holds the panel while the check is missing on a fresh report", () => {
    expect(scanGateOpen({ hasScan: false, completedAt: at(5_000), now })).toBe(false);
  });

  it("stops holding after the wait limit, so a check that can never run does not lock the panel", () => {
    expect(scanGateOpen({ hasScan: false, completedAt: at(SCAN_WAIT_LIMIT_MS + 1000), now })).toBe(true);
  });

  it("does not lock an old account whose report has no completion date", () => {
    expect(scanGateOpen({ hasScan: false, completedAt: null, now })).toBe(true);
  });
});
