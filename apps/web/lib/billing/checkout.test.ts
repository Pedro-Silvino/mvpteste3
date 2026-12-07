import { describe, expect, it } from "vitest";
import { canBuyPlan, cardCheckoutSchema, methodForPeriod, pixPlanSchema } from "./checkout";

const ORG = "11111111-1111-4111-8111-111111111111";

describe("checkout rules", () => {
  it("pays monthly by card and annual by Pix", () => {
    expect(methodForPeriod("mensal")).toBe("card");
    expect(methodForPeriod("anual")).toBe("pix");
  });

  it("only sells a bigger plan than the current one", () => {
    expect(canBuyPlan("express", "core")).toBe(true);
    expect(canBuyPlan(null, "pro")).toBe(true);
    expect(canBuyPlan("core", "pro")).toBe(true);
    expect(canBuyPlan("core", "core")).toBe(false);
    expect(canBuyPlan("pro", "core")).toBe(false);
    expect(canBuyPlan("scale", "pro")).toBe(false);
  });

  it("requires accepted terms and a plan that matches its tier", () => {
    expect(cardCheckoutSchema.safeParse({ orgId: ORG, plan: "core", tier: "simples", acceptTerms: true }).success).toBe(true);
    expect(cardCheckoutSchema.safeParse({ orgId: ORG, plan: "core", tier: "simples", acceptTerms: false }).success).toBe(false);
    expect(cardCheckoutSchema.safeParse({ orgId: ORG, plan: "core", tier: "medio_p", acceptTerms: true }).success).toBe(false);
    expect(pixPlanSchema.safeParse({ orgId: ORG, plan: "pro", tier: "medio_m", acceptTerms: true }).success).toBe(true);
    expect(pixPlanSchema.safeParse({ orgId: ORG, plan: "pro", tier: "simples", acceptTerms: true }).success).toBe(false);
  });

  it("has no field for the amount: the price is never taken from the browser", () => {
    const parsed = cardCheckoutSchema.parse({ orgId: ORG, plan: "core", tier: "simples", acceptTerms: true, amountCents: 1 });
    expect(Object.keys(parsed)).not.toContain("amountCents");
  });
});
