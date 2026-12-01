import type { BillablePlan } from "./prices";

export type AsaasMode = "sandbox" | "production";

export function asaasBaseUrl(mode: string | undefined): string {
  return mode === "production" ? "https://api.asaas.com/v3" : "https://api-sandbox.asaas.com/v3";
}

export function dueDateBrazil(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}

// UNDEFINED sends the customer to the Asaas invoice, where they pick PIX, boleto or card.
export function subscriptionBody(input: { customer: string; value: number; due: string; orgId: string; description: string }) {
  return {
    customer: input.customer,
    billingType: "UNDEFINED" as const,
    value: input.value,
    nextDueDate: input.due,
    cycle: "MONTHLY" as const,
    description: input.description,
    externalReference: input.orgId,
  };
}

export function customerIdFromList(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || !("data" in payload)) return null;
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data) || !data[0] || typeof data[0] !== "object") return null;
  const id = (data[0] as { id?: unknown }).id;
  return typeof id === "string" && id.length > 0 ? id : null;
}

export function idFromObject(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || !("id" in payload)) return null;
  const id = (payload as { id?: unknown }).id;
  return typeof id === "string" && id.length > 0 ? id : null;
}

export function firstInvoiceUrl(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || !("data" in payload)) return null;
  const data = (payload as { data?: unknown }).data;
  if (!Array.isArray(data)) return null;
  for (const row of data) {
    if (!row || typeof row !== "object" || !("invoiceUrl" in row)) continue;
    const url = (row as { invoiceUrl?: unknown }).invoiceUrl;
    if (typeof url === "string" && url.startsWith("https://")) return url;
  }
  return null;
}

export function planDescription(plan: BillablePlan): string {
  return plan === "core" ? "Sentinela Simples" : "Sentinela Médio";
}
