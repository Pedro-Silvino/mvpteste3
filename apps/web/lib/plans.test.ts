import { describe, expect, it } from "vitest";
import { isGuidedPlan, isPaidPlan, PAID_PLANS, PLANS, planName, plansOnOffer, PRO_OFFERED, REQUESTABLE_PLANS } from "./plans";

describe("plans", () => {
  it("has the free tier plus Simples, Médio and the future PRO, matching the database check constraint", () => {
    expect(PLANS.map((p) => p.id)).toEqual(["express", "core", "pro", "scale"]);
    expect(PAID_PLANS).toEqual(["core", "pro", "scale"]);
  });

  it("only Simples and Médio can be requested; PRO is coming soon", () => {
    expect(REQUESTABLE_PLANS).toEqual(["core", "pro"]);
    expect(PLANS.find((p) => p.id === "scale")?.comingSoon).toBe(true);
    expect(PLANS.filter((p) => p.comingSoon)).toHaveLength(1);
  });

  it("hides PRO from the launch offer", () => {
    expect(PRO_OFFERED).toBe(false);
    expect(plansOnOffer().map((p) => p.id)).toEqual(["express", "core", "pro"]);
    const text = JSON.stringify(plansOnOffer());
    expect(text).not.toMatch(/Provimento|CNJ|"name":"PRO"/);
  });

  it("paid is Simples or above; the guided process is Médio or above (mirrors org_is_pro)", () => {
    expect(isPaidPlan("express")).toBe(false);
    expect(isPaidPlan(null)).toBe(false);
    expect(isPaidPlan("core")).toBe(true);
    expect(isGuidedPlan("core")).toBe(false);
    expect(isGuidedPlan("pro")).toBe(true);
    expect(isGuidedPlan("scale")).toBe(true);
    expect(isGuidedPlan("essencial")).toBe(false);
  });

  it("shows no price anywhere (D10) and no leak-source promise at launch", () => {
    const text = JSON.stringify(PLANS);
    expect(text).not.toMatch(/R\$|\d+\s*\/\s*mês/);
    expect(text.toLowerCase()).not.toContain("vazament");
  });

  it("names the plans for the customer and falls back to the free name", () => {
    expect(planName("core")).toBe("Simples");
    expect(planName("pro")).toBe("Médio");
    expect(planName(undefined)).toBe("Grátis");
  });
});
