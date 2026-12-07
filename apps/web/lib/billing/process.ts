import type { BillingAction } from "./events";

type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string } | null }>;

// Aplica uma ação de webhook no banco (funções que só a service role executa). Devolve o resultado do banco
// ("paid", "duplicate", "already", "unknown", "amount_mismatch"...) ou "error"; nunca lança, para o webhook responder certo.
export async function applyBillingAction(rpc: Rpc, a: BillingAction): Promise<string> {
  if (a.kind === "ignore") return "ignored";
  try {
    const { data, error } = await (a.kind === "paid"
      ? rpc("apply_payment_paid", {
          p_event_id: a.eventId,
          p_provider_ref: a.providerRef,
          p_paid_at: a.paidAt ?? new Date().toISOString(),
          p_payment_id: a.paymentId ?? null,
          p_subscription: a.subscription ?? null,
          p_received: a.receivedCents,
        })
      : a.kind === "failed"
        ? rpc("apply_payment_failed", { p_event_id: a.eventId, p_provider_ref: a.providerRef })
        : rpc("apply_subscription_canceled", { p_event_id: a.eventId, p_subscription: a.subscription }));
    if (error) {
      console.error("billing rpc failed", { kind: a.kind, code: error.code });
      return "error";
    }
    return typeof data === "string" ? data : "error";
  } catch {
    return "error";
  }
}
