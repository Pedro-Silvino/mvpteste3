import { describe, expect, it } from "vitest";
import { formatBrl, isBillablePlan, PLACEHOLDER_PRICE_NOTE, PLAN_PRICES_BRL, PRICES_ARE_PLACEHOLDERS, priceBrl } from "./prices";

describe("plan prices", () => {
  it("keeps Simples and Médio as marked placeholders", () => {
    expect(PRICES_ARE_PLACEHOLDERS).toBe(true);
    expect(PLAN_PRICES_BRL.core).toBeGreaterThan(0);
    expect(PLAN_PRICES_BRL.pro).toBeGreaterThan(PLAN_PRICES_BRL.core);
    expect(PLACEHOLDER_PRICE_NOTE).toMatch(/provisório/);
    expect(PLACEHOLDER_PRICE_NOTE).toMatch(/prices\.ts/);
  });

  it("formats reais and rejects the free and PRO ids", () => {
    expect(formatBrl(priceBrl("core"))).toBe("R$ 1,00");
    expect(formatBrl(10)).toBe("R$ 10,00");
    expect(isBillablePlan("core")).toBe(true);
    expect(isBillablePlan("pro")).toBe(true);
    expect(isBillablePlan("express")).toBe(false);
    expect(isBillablePlan("scale")).toBe(false);
  });
});
