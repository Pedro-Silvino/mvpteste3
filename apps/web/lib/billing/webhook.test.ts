import { describe, expect, it } from "vitest";
import { applyBillingEvent, decideBillingEvent, subscriptionIdFrom, webhookAuthorized, type BillingStore } from "./webhook";

describe("asaas webhook", () => {
  it("accepts only the exact configured token", () => {
    expect(webhookAuthorized("segredo", "segredo")).toBe(true);
    expect(webhookAuthorized("segredo", "outro")).toBe(false);
    expect(webhookAuthorized("segredo", undefined)).toBe(false);
    expect(webhookAuthorized(null, "segredo")).toBe(false);
    expect(webhookAuthorized("segredo-extra", "segredo")).toBe(false);
  });

  it("reads the subscription id from a payment or a subscription event", () => {
    expect(subscriptionIdFrom({ payment: { subscription: "sub_1" } })).toBe("sub_1");
    expect(subscriptionIdFrom({ subscription: { id: "sub_2" } })).toBe("sub_2");
    expect(subscriptionIdFrom({ event: "PAYMENT_CREATED" })).toBeNull();
  });

  it("activates on payment and downgrades when the charge fails or the subscription ends", () => {
    expect(decideBillingEvent("PAYMENT_CONFIRMED", "sub_1")).toEqual({ action: "activate", subscriptionId: "sub_1" });
    expect(decideBillingEvent("PAYMENT_RECEIVED", "sub_1").action).toBe("activate");
    expect(decideBillingEvent("PAYMENT_OVERDUE", "sub_1")).toEqual({ action: "downgrade", subscriptionId: "sub_1", status: "overdue" });
    expect(decideBillingEvent("SUBSCRIPTION_DELETED", "sub_1")).toEqual({ action: "downgrade", subscriptionId: "sub_1", status: "canceled" });
    expect(decideBillingEvent("PAYMENT_CREATED", "sub_1")).toEqual({ action: "ignore" });
    expect(decideBillingEvent("PAYMENT_CONFIRMED", null)).toEqual({ action: "ignore" });
  });

  it("turns the paid plan on, then back to the free plan when the charge is overdue", async () => {
    const calls: string[] = [];
    const store: BillingStore = {
      seenEvent: async () => false,
      rememberEvent: async (id) => {
        calls.push(`remember:${id}`);
      },
      findSubscription: async () => ({ orgId: "org-1", plan: "pro" }),
      setPlan: async (orgId, plan, status) => {
        calls.push(`${orgId}:${plan}:${status}`);
      },
    };
    await applyBillingEvent({ id: "evt_1", event: "PAYMENT_RECEIVED", payment: { subscription: "sub_1" } }, store);
    await applyBillingEvent({ id: "evt_2", event: "PAYMENT_OVERDUE", payment: { subscription: "sub_1" } }, store);
    expect(calls).toEqual(["remember:evt_1", "org-1:pro:active", "remember:evt_2", "org-1:express:overdue"]);
  });

  it("does not apply the same event twice", async () => {
    let seen = false;
    const plans: string[] = [];
    const store: BillingStore = {
      seenEvent: async () => seen,
      rememberEvent: async () => {
        seen = true;
      },
      findSubscription: async () => ({ orgId: "org-1", plan: "core" }),
      setPlan: async (_org, plan) => {
        plans.push(plan);
      },
    };
    const body = { id: "evt_1", event: "PAYMENT_CONFIRMED", payment: { subscription: "sub_1" } };
    await applyBillingEvent(body, store);
    await applyBillingEvent(body, store);
    expect(plans).toEqual(["core"]);
  });
});
