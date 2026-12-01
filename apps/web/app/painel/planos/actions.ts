"use server";

import { redirect } from "next/navigation";
import { asaasBaseUrl, customerIdFromList, dueDateBrazil, firstInvoiceUrl, idFromObject, planDescription, subscriptionBody } from "@/lib/billing/asaas";
import { isBillablePlan, priceBrl } from "@/lib/billing/prices";
import { onlyDigits } from "@/lib/cnpj";
import { createClient } from "@/lib/supabase/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";

export type CheckoutState = { error?: string };

type AsaasResult = { ok: boolean; status: number; json: unknown };

async function asaas(path: string, method: string, body?: unknown): Promise<AsaasResult> {
  const key = process.env.ASAAS_API_KEY;
  if (!key) return { ok: false, status: 0, json: null };
  const res = await fetch(`${asaasBaseUrl(process.env.ASAAS_ENV)}${path}`, {
    method,
    headers: { "content-type": "application/json", access_token: key },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, json };
}

function serviceDb() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createServiceClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function startCheckout(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const orgId = String(formData.get("orgId") ?? "");
  const plan = String(formData.get("plan") ?? "");
  if (!isBillablePlan(plan)) return { error: "Escolha Simples ou Médio." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous || !user.email) return { error: "Crie a conta com e-mail e senha para assinar." };
  if (!user.email_confirmed_at) return { error: "Confirme o e-mail da conta antes de assinar." };

  const { data: member } = await supabase.from("memberships").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle();
  if (member?.role !== "owner") return { error: "Só quem criou a empresa pode assinar." };

  const { data: org } = await supabase.from("organizations").select("name, cnpj").eq("id", orgId).maybeSingle();
  const cnpj = onlyDigits(org?.cnpj ?? "");
  if (cnpj.length !== 14) return { error: "Informe o CNPJ em Dados da empresa antes de assinar." };

  const db = serviceDb();
  if (!db || !process.env.ASAAS_API_KEY) return { error: "A cobrança ainda não está configurada." };

  const listed = await asaas(`/customers?externalReference=${encodeURIComponent(orgId)}&limit=1`, "GET");
  let customerId = customerIdFromList(listed.json);
  if (!customerId) {
    const created = await asaas("/customers", "POST", {
      name: org?.name || "Empresa",
      email: user.email,
      cpfCnpj: cnpj,
      externalReference: orgId,
    });
    customerId = idFromObject(created.json);
    if (!customerId) {
      const byCnpj = await asaas(`/customers?cpfCnpj=${cnpj}&limit=1`, "GET");
      customerId = customerIdFromList(byCnpj.json);
    }
    if (!customerId) return { error: "Não conseguimos abrir a cobrança. Tente de novo." };
  }

  const { data: current } = await db
    .from("billing_subscriptions")
    .select("asaas_subscription_id, status")
    .eq("org_id", orgId)
    .maybeSingle();
  if (current?.asaas_subscription_id && current.status === "active") {
    await asaas(`/subscriptions/${encodeURIComponent(current.asaas_subscription_id)}`, "DELETE");
  }

  const createdSub = await asaas(
    "/subscriptions",
    "POST",
    subscriptionBody({
      customer: customerId,
      value: priceBrl(plan),
      due: dueDateBrazil(),
      orgId,
      description: planDescription(plan),
    }),
  );
  const subscriptionId = idFromObject(createdSub.json);
  if (!createdSub.ok || !subscriptionId) return { error: "Não conseguimos abrir a cobrança. Tente de novo." };

  const payments = await asaas(`/subscriptions/${encodeURIComponent(subscriptionId)}/payments`, "GET");
  const invoiceUrl = firstInvoiceUrl(payments.json);
  if (!invoiceUrl) return { error: "A cobrança foi criada, mas o link de pagamento não veio. Tente de novo." };

  const { error: saveError } = await db.from("billing_subscriptions").upsert({
    org_id: orgId,
    plan,
    asaas_customer_id: customerId,
    asaas_subscription_id: subscriptionId,
    status: "pending",
    updated_at: new Date().toISOString(),
  });
  if (saveError) return { error: "Não conseguimos registrar a assinatura. Tente de novo." };

  redirect(invoiceUrl);
}
