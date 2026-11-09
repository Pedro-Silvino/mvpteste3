"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { subscribeErrorMessage } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";

// Which size goes with which plan (the database checks the same rule; this saves a round trip on a bad request).
const schema = z
  .object({
    orgId: z.uuid(),
    plan: z.enum(["core", "pro"]),
    tier: z.enum(["simples", "medio_p", "medio_m"]),
    period: z.enum(["mensal", "anual"]),
    acceptTerms: z.literal(true),
  })
  .refine((v) => (v.plan === "core" ? v.tier === "simples" : v.tier !== "simples"));

export type SubscribeResult =
  | { ok: true; plan: string; billingStatus: string }
  | { ok: false; error: string; needsAccount?: boolean };

// "Contratar agora": the database function reads the price from public.plan_prices and activates the plan (or, once
// payment is required, leaves it waiting for the payment). Nothing about the amount comes from the browser.
export async function subscribePlan(input: unknown): Promise<SubscribeResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Confira as opções e aceite os termos para contratar." };

  const supabase = await createClient();
  // New RPC: not in the generated types until the migration is applied and the types are regenerated.
  const { data, error } = await (supabase as unknown as { rpc: (n: string, a: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }> }).rpc(
    "subscribe_plan",
    {
      p_org: parsed.data.orgId,
      p_plan: parsed.data.plan,
      p_tier: parsed.data.tier,
      p_period: parsed.data.period,
      p_terms_version: process.env.TERMS_VERSION || "1.0",
    },
  );
  if (error) {
    console.error("subscribe_plan failed", { message: error.message });
    return { ok: false, error: subscribeErrorMessage(error.message), needsAccount: error.message.includes("account_required") || undefined };
  }
  const result = (data ?? {}) as { plan?: string; billing_status?: string };
  revalidatePath("/painel", "layout");
  return { ok: true, plan: result.plan ?? parsed.data.plan, billingStatus: result.billing_status ?? "sem_cobranca" };
}
