import { asaasEnv } from "./env";

// Tudo pelo Asaas: assinatura mensal no cartão e Pix (anual e avulsos). Chamadas HTTP diretas, sem pacote.
// O cartão é digitado na PÁGINA DO ASAAS, nunca no nosso site: o número do cartão não passa pelo nosso servidor.
// ATENÇÃO: escrito a partir da documentação pública do Asaas, ainda NÃO testado contra o sandbox (precisa de chave).
async function asaas<T>(path: string, init?: { method?: "GET" | "POST" | "DELETE"; body?: unknown }): Promise<T> {
  const { apiKey, baseUrl } = asaasEnv();
  if (!apiKey) throw new Error("Missing ASAAS_API_KEY (see .env.example)");
  const res = await fetch(`${baseUrl}${path}`, {
    method: init?.method ?? "GET",
    headers: { "content-type": "application/json", access_token: apiKey, "user-agent": "sentinela" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`asaas_${res.status}`); // o corpo pode ter dado pessoal: não vai para o log
  return (await res.json()) as T;
}

// Só mandamos a pessoa para uma página https do próprio Asaas.
export function isAsaasUrl(url: string | undefined | null): boolean {
  try {
    const u = new URL(url ?? "");
    return u.protocol === "https:" && (u.hostname === "asaas.com" || u.hostname.endsWith(".asaas.com"));
  } catch {
    return false;
  }
}

const reais = (cents: number) => Number((cents / 100).toFixed(2));
const day = (offsetMs = 0) => new Date(Date.now() + offsetMs).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

// O Asaas exige o documento de quem paga (CNPJ da empresa). O cliente é criado uma vez e reaproveitado.
export async function createCustomer(i: { orgId: string; name: string; cnpj: string }): Promise<string> {
  const customer = await asaas<{ id: string }>("/customers", { method: "POST", body: { name: i.name, cpfCnpj: i.cnpj, externalReference: i.orgId } });
  return customer.id;
}

export type PixCharge = { providerRef: string; qrImageBase64: string; copyPaste: string; expiresAt: string };

// `externalReference` é o id da NOSSA cobrança e volta no webhook; o valor é calculado no servidor.
export async function createPixCharge(i: { customerId: string; paymentId: string; amountCents: number; description: string }): Promise<PixCharge> {
  const payment = await asaas<{ id: string }>("/payments", {
    method: "POST",
    body: { customer: i.customerId, billingType: "PIX", value: reais(i.amountCents), dueDate: day(24 * 3600 * 1000), description: i.description, externalReference: i.paymentId },
  });
  const qr = await asaas<{ encodedImage: string; payload: string; expirationDate: string }>(`/payments/${payment.id}/pixQrCode`);
  return { providerRef: payment.id, qrImageBase64: qr.encodedImage, copyPaste: qr.payload, expiresAt: qr.expirationDate };
}

export type CardSubscription = { subscriptionId: string; firstPaymentId: string; invoiceUrl: string };

// Assinatura mensal: a primeira cobrança vence hoje; a pessoa paga na página dela (invoiceUrl) e o Asaas repete todo mês.
export async function createCardSubscription(i: { customerId: string; paymentId: string; amountCents: number; description: string }): Promise<CardSubscription> {
  const sub = await asaas<{ id: string }>("/subscriptions", {
    method: "POST",
    body: { customer: i.customerId, billingType: "CREDIT_CARD", value: reais(i.amountCents), nextDueDate: day(), cycle: "MONTHLY", description: i.description, externalReference: i.paymentId },
  });
  const list = await asaas<{ data: { id: string; invoiceUrl?: string }[] }>(`/subscriptions/${sub.id}/payments`);
  const first = list.data?.[0];
  if (!first || !isAsaasUrl(first.invoiceUrl)) throw new Error("asaas_no_invoice");
  return { subscriptionId: sub.id, firstPaymentId: first.id, invoiceUrl: first.invoiceUrl as string };
}

// Usada para apagar uma assinatura que a pessoa começou e não pagou, antes de abrir outra.
export async function cancelSubscription(subscriptionId: string): Promise<void> {
  await asaas(`/subscriptions/${encodeURIComponent(subscriptionId)}`, { method: "DELETE" });
}
