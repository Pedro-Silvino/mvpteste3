import { describe, expect, it } from "vitest";
import { PARTNER_TOUR_STEPS, partnerTourStorageKey, TOUR_STEPS, tourStorageKey } from "./tour";

describe("tour", () => {
  it("has a short list of steps with title and text", () => {
    expect(TOUR_STEPS.length).toBeGreaterThanOrEqual(4);
    expect(TOUR_STEPS.length).toBeLessThanOrEqual(7);
    for (const s of TOUR_STEPS) {
      expect(s.title.length).toBeGreaterThan(3);
      expect(s.text.length).toBeGreaterThan(20);
    }
  });
  it("never uses words the brand rules forbid", () => {
    const all = TOUR_STEPS.map((s) => `${s.title} ${s.text}`).join(" ").toLowerCase();
    for (const bad of ["empresa segura", "100% seguro", "risco zero", "certificad", "blindagem", "garantia de aceitação", "desconto no seguro"]) {
      expect(all).not.toContain(bad);
    }
  });
  it("only highlights real painel routes", () => {
    for (const s of TOUR_STEPS) if (s.target) expect(s.target).toMatch(/^\/(painel(\/[a-z]+)?|executivo)$/);
  });
  it("remembers the choice per company", () => {
    expect(tourStorageKey("abc")).toBe("sentinela:tour:v1:abc");
    expect(tourStorageKey("abc")).not.toBe(tourStorageKey("def"));
  });

  it("has a broker tour that highlights only spots of the broker panel", () => {
    expect(PARTNER_TOUR_STEPS.length).toBeGreaterThanOrEqual(4);
    for (const s of PARTNER_TOUR_STEPS) if (s.target) expect(s.target).toMatch(/^partner:(minha-empresa|convite|novo|resumo|clientes)$/);
    expect(PARTNER_TOUR_STEPS.some((s) => s.target === "partner:novo")).toBe(true);
  });
  it("keeps the broker tour free of forbidden words and keyed per broker", () => {
    const all = PARTNER_TOUR_STEPS.map((s) => `${s.title} ${s.text}`).join(" ").toLowerCase();
    for (const bad of ["empresa segura", "100% seguro", "risco zero", "certificad", "blindagem", "garantia de aceitação", "desconto no seguro"]) {
      expect(all).not.toContain(bad);
    }
    expect(partnerTourStorageKey("abc-123")).not.toBe(tourStorageKey("abc-123"));
  });
});
