import { describe, expect, it, vi } from "vitest";
import { isAsaasUrl } from "./asaas";
import { mapAsaasEvent } from "./events";
import { applyBillingAction } from "./process";

const PAY = "22222222-2222-4222-8222-222222222222";
const body = (event: string, over: Record<string, unknown> = {}) => ({ event, payment: { id: "pay_1", externalReference: PAY, value: 39.9, paymentDate: "2026-12-07", ...over } });

describe("Asaas events", () => {
  it("turns a received payment into a payment tied to our own id, with the amount in cents", () => {
    expect(mapAsaasEvent(body("PAYMENT_RECEIVED"))).toMatchObject({ kind: "paid", eventId: "PAYMENT_RECEIVED:pay_1", providerRef: "pay_1", paymentId: PAY, receivedCents: 3990 });
  });

  it("carries the subscription of a monthly card charge", () => {
    expect(mapAsaasEvent(body("PAYMENT_CONFIRMED", { subscription: "sub_1", value: 149 }))).toMatchObject({ subscription: "sub_1", receivedCents: 14900 });
  });

  it("rounds the amount without floating point drift", () => {
    expect(mapAsaasEvent(body("PAYMENT_CONFIRMED", { value: 1490.1 }))).toMatchObject({ receivedCents: 149010 });
  });

  it("drops an external reference that is not one of our ids", () => {
    expect(mapAsaasEvent(body("PAYMENT_RECEIVED", { externalReference: "qualquer coisa" }))).toMatchObject({ paymentId: undefined });
  });

  it("maps overdue and refused card to failed, and a deleted subscription to canceled", () => {
    expect(mapAsaasEvent(body("PAYMENT_OVERDUE"))).toEqual({ kind: "failed", eventId: "PAYMENT_OVERDUE:pay_1", providerRef: "pay_1" });
    expect(mapAsaasEvent(body("PAYMENT_CREDIT_CARD_CAPTURE_REFUSED"))).toMatchObject({ kind: "failed" });
    expect(mapAsaasEvent({ event: "SUBSCRIPTION_DELETED", subscription: { id: "sub_1" } })).toEqual({ kind: "canceled", eventId: "SUBSCRIPTION_DELETED:sub_1", subscription: "sub_1" });
  });

  it("ignores everything else", () => {
    expect(mapAsaasEvent(body("PAYMENT_CREATED"))).toEqual({ kind: "ignore" });
    expect(mapAsaasEvent({ event: "SUBSCRIPTION_CREATED", subscription: { id: "sub_1" } })).toEqual({ kind: "ignore" });
    expect(mapAsaasEvent({ event: "PAYMENT_RECEIVED" })).toEqual({ kind: "ignore" });
    expect(mapAsaasEvent("lixo")).toEqual({ kind: "ignore" });
  });
});

describe("card payment page", () => {
  it("only sends the person to an https page of Asaas", () => {
    expect(isAsaasUrl("https://www.asaas.com/i/abc")).toBe(true);
    expect(isAsaasUrl("https://sandbox.asaas.com/i/abc")).toBe(true);
    for (const bad of ["http://www.asaas.com/i/abc", "https://asaas.com.evil.example/i", "https://evilasaas.com/i", "javascript:alert(1)", "", undefined]) {
      expect(isAsaasUrl(bad), String(bad)).toBe(false);
    }
  });
});

describe("applying an action in the database", () => {
  it("calls the paid function with the received amount the database will check", async () => {
    const rpc = vi.fn(async (...args: [string, Record<string, unknown>]) => ({ data: args.length ? "paid" : null, error: null }));
    expect(await applyBillingAction(rpc, mapAsaasEvent(body("PAYMENT_CONFIRMED", { subscription: "sub_1" })))).toBe("paid");
    expect(rpc).toHaveBeenCalledWith("apply_payment_paid", expect.objectContaining({ p_provider_ref: "pay_1", p_subscription: "sub_1", p_payment_id: PAY, p_received: 3990 }));
  });

  it("routes failed and canceled actions to their own functions", async () => {
    const rpc = vi.fn(async (...args: [string, Record<string, unknown>]) => ({ data: args.length ? "failed" : null, error: null }));
    await applyBillingAction(rpc, { kind: "failed", eventId: "e", providerRef: "r" });
    await applyBillingAction(rpc, { kind: "canceled", eventId: "e2", subscription: "sub_1" });
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["apply_payment_failed", "apply_subscription_canceled"]);
  });

  it("does nothing for an ignored event", async () => {
    const rpc = vi.fn();
    expect(await applyBillingAction(rpc, { kind: "ignore" })).toBe("ignored");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("never throws: a database error becomes \"error\" so the webhook can answer and Asaas retries", async () => {
    const canceled = { kind: "canceled", eventId: "e", subscription: "s" } as const;
    expect(await applyBillingAction(async () => ({ data: null, error: { code: "42501" } }), canceled)).toBe("error");
    expect(await applyBillingAction(async () => Promise.reject(new Error("rede")), canceled)).toBe("error");
  });
});
