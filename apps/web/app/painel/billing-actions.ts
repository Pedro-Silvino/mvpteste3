"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { cancelSubscription, createCardSubscription, createCustomer, createPixCharge } from "@/lib/billing/asaas";
import { adminClient } from "@/lib/billing/admin";
import { canBuyPlan, CHECKOUT_MESSAGE, type CheckoutError, cardCheckoutSchema, pixPlanSchema, pixReportSchema } from "@/lib/billing/checkout";
import { billingEnabled } from "@/lib/billing/env";
import { REPORT_SINGLE_PRICE_CENTS } from "@/lib/offer";
import { isPaidPlan } from "@/lib/plans";
import { createClient } from "@/lib/supabase/server";

// Ações de cobrança. Antes de qualquer cobrança, a SESSÃO do usuário confirma que ele é o dono da empresa; só depois a chave
// service role grava a cobrança. O valor é lido de plan_prices (ou da constante do servidor), nunca do navegador.
type Fail = { ok: false; error: string };
const fail = (e: CheckoutError): Fail => ({ ok: false, error: CHECKOUT_MESSAGE[e] });
const termsVersion = () => process.env.TERMS_VERSION ?? "1.0";
type Session = Awaited<ReturnType<typeof createClient>>;

async function owner(orgId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return { ok: false as const, error: "login" as const };
  const { data: m } = await supabase.from("memberships").select("role").eq("org_id", orgId).eq("user_id", user.id).maybeSingle();
  if (m?.role !== "owner") return { ok: false as const, error: "forbidden" as const };
  return { ok: true as const, supabase, user };
}

// plan_prices ainda não está nos tipos gerados (mesmo motivo de lib/pricing-data.ts): leitura sem tipo.
async function priceOf(supabase: Session, plan: string, tier: string, period: "mensal" | "anual") {
  const { data } = await (supabase as unknown as SupabaseClient).from("plan_prices").select("price_cents").eq("plan", plan).eq("tier", tier).eq("period", period).eq("active", true).maybeSingle();
  return (data as { price_cents?: number } | null)?.price_cents ?? null;
}

// Dados do pagador (CNPJ obrigatório) e o cliente no Asaas, criado uma vez por empresa.
async function payer(supabase: Session, orgId: string) {
  const { data: org } = await supabase.from("organizations").select("name, legal_name, cnpj, plan").eq("id", orgId).maybeSingle();
  if (!org?.cnpj) return null;
  const admin = adminClient();
  const { data: billing } = await admin.from("org_billing").select("provider_customer_id, provider_subscription_id").eq("org_id", orgId).maybeSingle();
  let customerId: string | null = billing?.provider_customer_id ?? null;
  if (!customerId) {
    customerId = await createCustomer({ orgId, name: org.legal_name || org.name, cnpj: org.cnpj });
    await admin.from("org_billing").upsert({ org_id: orgId, provider_customer_id: customerId, updated_at: new Date().toISOString() }, { onConflict: "org_id" });
  }
  return { admin, customerId, plan: org.plan as string, subscriptionId: (billing?.provider_subscription_id ?? null) as string | null };
}

export type CardStart = { ok: true; paymentId: string; invoiceUrl: string } | Fail;

// Mensalidade no cartão: cria a assinatura no Asaas e devolve a página segura do Asaas onde o cartão é digitado.
export async function startCardCheckout(input: unknown): Promise<CardStart> {
  const parsed = cardCheckoutSchema.safeParse(input);
  if (!parsed.success) return fail("price");
  if (!billingEnabled()) return fail("unavailable");
  const { orgId, plan, tier } = parsed.data;
  const who = await owner(orgId);
  if (!who.ok) return fail(who.error);
  const amount = await priceOf(who.supabase, plan, tier, "mensal");
  if (!amount) return fail("price");

  try {
    const p = await payer(who.supabase, orgId);
    if (!p) return fail("cnpj");
    if (!canBuyPlan(p.plan, plan)) return fail("plan");
    // Quem já paga uma assinatura não abre outra (cobraria duas vezes). A que foi começada e não paga é apagada.
    if (p.subscriptionId) {
      if (isPaidPlan(p.plan)) return fail("subscribed");
      await cancelSubscription(p.subscriptionId);
    }
    const { data: pay, error } = await p.admin
      .from("billing_payments")
      .insert({ org_id: orgId, kind: "assinatura_cartao", amount_cents: amount, plan, tier, period: "mensal", terms_version: termsVersion(), created_by: who.user.id })
      .select("id")
      .single();
    if (error || !pay) return fail("unavailable");
    try {
      const sub = await createCardSubscription({ customerId: p.customerId, paymentId: pay.id, amountCents: amount, description: `Sentinela ${plan === "core" ? "Simples" : "Médio"} - mensalidade` });
      await p.admin.from("billing_payments").update({ provider_ref: sub.firstPaymentId, provider_subscription_id: sub.subscriptionId }).eq("id", pay.id);
      await p.admin.from("org_billing").update({ provider_subscription_id: sub.subscriptionId, updated_at: new Date().toISOString() }).eq("org_id", orgId);
      return { ok: true, paymentId: pay.id, invoiceUrl: sub.invoiceUrl };
    } catch (e) {
      await p.admin.from("billing_payments").update({ status: "cancelada" }).eq("id", pay.id);
      throw e;
    }
  } catch (e) {
    console.error("startCardCheckout failed", { message: e instanceof Error ? e.message : "unknown" });
    return fail("unavailable");
  }
}

export type PixStart = { ok: true; paymentId: string; qrImageBase64: string; copyPaste: string; expiresAt: string; amountCents: number } | Fail;

async function startPix(
  who: { supabase: Session; user: { id: string } },
  i: { orgId: string; kind: "plano_anual_pix" | "relatorio_avulso"; amountCents: number; plan?: "core" | "pro"; tier?: string; description: string; terms?: string },
): Promise<PixStart> {
  try {
    const p = await payer(who.supabase, i.orgId);
    if (!p) return fail("cnpj");
    if (i.plan) {
      if (!canBuyPlan(p.plan, i.plan)) return fail("plan");
      if (p.subscriptionId && isPaidPlan(p.plan)) return fail("subscribed");
    }
    const { data: pay, error } = await p.admin
      .from("billing_payments")
      .insert({ org_id: i.orgId, kind: i.kind, amount_cents: i.amountCents, plan: i.plan ?? null, tier: i.tier ?? null, period: i.kind === "plano_anual_pix" ? "anual" : null, terms_version: i.terms ?? null, created_by: who.user.id })
      .select("id")
      .single();
    if (error || !pay) return fail("unavailable");
    try {
      const charge = await createPixCharge({ customerId: p.customerId, paymentId: pay.id, amountCents: i.amountCents, description: i.description });
      await p.admin.from("billing_payments").update({ provider_ref: charge.providerRef }).eq("id", pay.id);
      return { ok: true, paymentId: pay.id, qrImageBase64: charge.qrImageBase64, copyPaste: charge.copyPaste, expiresAt: charge.expiresAt, amountCents: i.amountCents };
    } catch (e) {
      await p.admin.from("billing_payments").update({ status: "cancelada" }).eq("id", pay.id);
      throw e;
    }
  } catch (e) {
    console.error("startPix failed", { message: e instanceof Error ? e.message : "unknown" });
    return fail("unavailable");
  }
}

// Plano anual: um Pix de 10 mensalidades; o plano vale por 365 dias a partir da confirmação.
export async function startPixPlanCheckout(input: unknown): Promise<PixStart> {
  const parsed = pixPlanSchema.safeParse(input);
  if (!parsed.success) return fail("price");
  if (!billingEnabled()) return fail("unavailable");
  const { orgId, plan, tier } = parsed.data;
  const who = await owner(orgId);
  if (!who.ok) return fail(who.error);
  const amount = await priceOf(who.supabase, plan, tier, "anual");
  if (!amount) return fail("price");
  return startPix(who, { orgId, kind: "plano_anual_pix", amountCents: amount, plan, tier, description: `Sentinela ${plan === "core" ? "Simples" : "Médio"} - plano anual`, terms: termsVersion() });
}

// Relatório completo avulso (valor da constante do servidor): libera o download por 30 dias.
export async function startPixReportCheckout(input: unknown): Promise<PixStart> {
  const parsed = pixReportSchema.safeParse(input);
  if (!parsed.success) return fail("price");
  if (!billingEnabled()) return fail("unavailable");
  const who = await owner(parsed.data.orgId);
  if (!who.ok) return fail(who.error);
  return startPix(who, { orgId: parsed.data.orgId, kind: "relatorio_avulso", amountCents: REPORT_SINGLE_PRICE_CENTS, description: "Sentinela - relatório completo avulso" });
}

// A tela pergunta de tempos em tempos se o webhook já confirmou. RLS: só quem é da empresa enxerga a cobrança.
export async function paymentStatus(paymentId: string): Promise<"pendente" | "paga" | "falhou" | "cancelada" | "desconhecida"> {
  if (!z.uuid().safeParse(paymentId).success) return "desconhecida";
  const supabase = await createClient();
  const { data } = await supabase.from("billing_payments" as never).select("status").eq("id", paymentId).maybeSingle();
  const status = (data as { status?: string } | null)?.status;
  if (status === "paga") revalidatePath("/painel", "layout");
  return status === "pendente" || status === "paga" || status === "falhou" || status === "cancelada" ? status : "desconhecida";
}
