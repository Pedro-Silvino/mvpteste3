import { z } from "zod";

// Traduz o que o Asaas manda no webhook em uma ação para o banco. Nada aqui fala com rede ou banco.
// Só o que passa pela validação vira ação; o resto é ignorado em silêncio (o webhook responde 200 e não faz nada).
export type BillingAction =
  | { kind: "paid"; eventId: string; providerRef: string; paidAt: string | null; paymentId?: string; subscription?: string; receivedCents: number | null }
  | { kind: "failed"; eventId: string; providerRef: string }
  | { kind: "canceled"; eventId: string; subscription: string }
  | { kind: "ignore" };

const IGNORE: BillingAction = { kind: "ignore" };

const paymentBody = z.object({
  event: z.string(),
  payment: z.object({
    id: z.string().min(1),
    externalReference: z.string().nullish(),
    subscription: z.string().nullish(),
    value: z.number().nullish(),
    paymentDate: z.string().nullish(),
  }),
});
const subscriptionBody = z.object({ event: z.string(), subscription: z.object({ id: z.string().min(1) }) });

const PAID = ["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"];
const FAILED = ["PAYMENT_OVERDUE", "PAYMENT_DELETED", "PAYMENT_CREDIT_CARD_CAPTURE_REFUSED"];
const CANCELED = ["SUBSCRIPTION_DELETED", "SUBSCRIPTION_INACTIVATED"];

// No cartão o Asaas manda CONFIRMED e, dias depois, RECEIVED da mesma cobrança: o segundo volta "already" do banco.
export function mapAsaasEvent(body: unknown): BillingAction {
  const sub = subscriptionBody.safeParse(body);
  if (sub.success && CANCELED.includes(sub.data.event)) {
    return { kind: "canceled", eventId: `${sub.data.event}:${sub.data.subscription.id}`, subscription: sub.data.subscription.id };
  }
  const b = paymentBody.safeParse(body);
  if (!b.success) return IGNORE;
  const { event, payment } = b.data;
  const eventId = `${event}:${payment.id}`;
  if (PAID.includes(event)) {
    const ref = z.uuid().safeParse(payment.externalReference);
    return {
      kind: "paid",
      eventId,
      providerRef: payment.id,
      paidAt: payment.paymentDate ? new Date(`${payment.paymentDate}T12:00:00-03:00`).toISOString() : null,
      paymentId: ref.success ? ref.data : undefined,
      subscription: payment.subscription ?? undefined,
      receivedCents: typeof payment.value === "number" ? Math.round(payment.value * 100) : null,
    };
  }
  if (FAILED.includes(event)) return { kind: "failed", eventId, providerRef: payment.id };
  return IGNORE;
}
