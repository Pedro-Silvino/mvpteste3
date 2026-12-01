import { describe, expect, it } from "vitest";
import { asaasBaseUrl, customerIdFromList, firstInvoiceUrl, subscriptionBody } from "./asaas";

describe("asaas client helpers", () => {
  it("uses the sandbox host unless the env says production", () => {
    expect(asaasBaseUrl(undefined)).toBe("https://api-sandbox.asaas.com/v3");
    expect(asaasBaseUrl("sandbox")).toBe("https://api-sandbox.asaas.com/v3");
    expect(asaasBaseUrl("production")).toBe("https://api.asaas.com/v3");
  });

  it("builds a monthly subscription the customer pays with PIX, boleto or card", () => {
    expect(
      subscriptionBody({ customer: "cus_1", value: 1, due: "2026-12-01", orgId: "org-1", description: "Sentinela Simples" }),
    ).toEqual({
      customer: "cus_1",
      billingType: "UNDEFINED",
      value: 1,
      nextDueDate: "2026-12-01",
      cycle: "MONTHLY",
      description: "Sentinela Simples",
      externalReference: "org-1",
    });
  });

  it("reads the customer id and only https invoice links", () => {
    expect(customerIdFromList({ data: [{ id: "cus_9" }] })).toBe("cus_9");
    expect(customerIdFromList({ data: [] })).toBeNull();
    expect(firstInvoiceUrl({ data: [{ invoiceUrl: "http://asaas.com/i/1" }, { invoiceUrl: "https://sandbox.asaas.com/i/2" }] })).toBe(
      "https://sandbox.asaas.com/i/2",
    );
    expect(firstInvoiceUrl({})).toBeNull();
  });
});
