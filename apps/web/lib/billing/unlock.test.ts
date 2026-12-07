import { describe, expect, it } from "vitest";
import { canDownloadReport, hasReportUnlock } from "./unlock";

describe("who downloads which report", () => {
  it("keeps the paid-plan rules: Simples gets the summary and the monthly ones, Médio gets everything", () => {
    expect(canDownloadReport({ plan: "core", unlocked: false, kind: "express" })).toBe(true);
    expect(canDownloadReport({ plan: "core", unlocked: false, kind: "mensal" })).toBe(true);
    expect(canDownloadReport({ plan: "core", unlocked: false, kind: "completo" })).toBe(false);
    expect(canDownloadReport({ plan: "pro", unlocked: false, kind: "dossie" })).toBe(true);
  });

  it("gives nothing without a plan or a purchase", () => {
    for (const kind of ["express", "completo", "mensal", "dossie"]) expect(canDownloadReport({ plan: "express", unlocked: false, kind })).toBe(false);
  });

  it("a single purchase unlocks the complete diagnostic only, not the dossier or the monthly reports", () => {
    expect(canDownloadReport({ plan: "express", unlocked: true, kind: "express" })).toBe(true);
    expect(canDownloadReport({ plan: "express", unlocked: true, kind: "completo" })).toBe(true);
    expect(canDownloadReport({ plan: "express", unlocked: true, kind: "dossie" })).toBe(false);
    expect(canDownloadReport({ plan: "express", unlocked: true, kind: "mensal" })).toBe(false);
  });
});

describe("unlock lookup", () => {
  const client = (result: unknown) => ({ from: () => ({ select: () => ({ eq: () => ({ gt: () => ({ limit: async () => result }) }) }) }) });

  it("is true only when an unexpired purchase exists", async () => {
    expect(await hasReportUnlock(client({ data: [{ id: "u1" }] }), "o")).toBe(true);
    expect(await hasReportUnlock(client({ data: [] }), "o")).toBe(false);
  });

  it("never unlocks by mistake when the query fails", async () => {
    expect(await hasReportUnlock(client({ data: null, error: { message: "x" } }), "o")).toBe(false);
    expect(await hasReportUnlock({ from: () => { throw new Error("boom"); } }, "o")).toBe(false);
  });
});
