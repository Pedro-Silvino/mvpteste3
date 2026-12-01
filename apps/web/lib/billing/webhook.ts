import { timingSafeEqual } from "node:crypto";

export type BillingStatus = "pending" | "active" | "overdue" | "canceled";

export type BillingDecision =
  | { action: "ignore" }
  | { action: "activate"; subscriptionId: string }
  | { action: "downgrade"; subscriptionId: string; status: "overdue" | "canceled" };

const ACTIVATE = new Set(["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);
const OVERDUE = new Set(["PAYMENT_OVERDUE"]);
const CANCEL = new Set(["PAYMENT_DELETED", "PAYMENT_REFUNDED", "SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"]);

export function webhookAuthorized(header: string | null, expected: string | undefined): boolean {
  if (!header || !expected) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function subscriptionIdFrom(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const record = body as { payment?: { subscription?: unknown }; subscription?: { id?: unknown } | string };
  const fromPayment = record.payment?.subscription;
  if (typeof fromPayment === "string" && fromPayment) return fromPayment;
  if (typeof record.subscription === "string" && record.subscription) return record.subscription;
  if (record.subscription && typeof record.subscription === "object" && typeof record.subscription.id === "string") {
    return record.subscription.id;
  }
  return null;
}

export function eventIdFrom(body: unknown): string | null {
  if (!body || typeof body !== "object" || !("id" in body)) return null;
  const id = (body as { id?: unknown }).id;
  return typeof id === "string" && id.length > 0 ? id : null;
}

export function eventNameFrom(body: unknown): string {
  if (!body || typeof body !== "object" || !("event" in body)) return "";
  const event = (body as { event?: unknown }).event;
  return typeof event === "string" ? event : "";
}

export type SubscriptionRow = { orgId: string; plan: "core" | "pro" };

export type BillingStore = {
  seenEvent: (eventId: string) => Promise<boolean>;
  rememberEvent: (eventId: string) => Promise<void>;
  findSubscription: (asaasSubscriptionId: string) => Promise<SubscriptionRow | null>;
  setPlan: (orgId: string, plan: "express" | "core" | "pro", status: BillingStatus) => Promise<void>;
};

// Applies one already-authenticated event. Unknown subscriptions and repeats are ignored.
export async function applyBillingEvent(body: unknown, store: BillingStore): Promise<void> {
  const eventId = eventIdFrom(body);
  const decision = decideBillingEvent(eventNameFrom(body), subscriptionIdFrom(body));
  if (!eventId || decision.action === "ignore") return;
  if (await store.seenEvent(eventId)) return;
  await store.rememberEvent(eventId);
  const row = await store.findSubscription(decision.subscriptionId);
  if (!row) return;
  if (decision.action === "activate") await store.setPlan(row.orgId, row.plan, "active");
  else await store.setPlan(row.orgId, "express", decision.status);
}

export function decideBillingEvent(event: string, subscriptionId: string | null): BillingDecision {
  if (!subscriptionId) return { action: "ignore" };
  if (ACTIVATE.has(event)) return { action: "activate", subscriptionId };
  if (OVERDUE.has(event)) return { action: "downgrade", subscriptionId, status: "overdue" };
  if (CANCEL.has(event)) return { action: "downgrade", subscriptionId, status: "canceled" };
  return { action: "ignore" };
}
