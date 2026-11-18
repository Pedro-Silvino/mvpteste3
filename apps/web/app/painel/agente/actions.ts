"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseManualSnapshot } from "@/lib/snapshot";
import { createClient } from "@/lib/supabase/server";

export type TokenState = { token?: string; error?: string };

const labelSchema = z.string().trim().min(2, "Dê um nome ao token (ex.: TI matriz).").max(60, "Nome muito longo (máximo 60).");

// The plain token exists only in this response. The database keeps just its SHA-256.
export async function createToken(orgId: string, _prev: TokenState, formData: FormData): Promise<TokenState> {
  if (!z.uuid().safeParse(orgId).success) return { error: "Não conseguimos gerar o token. Tente de novo." };
  const label = labelSchema.safeParse(formData.get("label") ?? "");
  if (!label.success) return { error: label.error.issues[0].message };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_agent_token", { p_org: orgId, p_label: label.data });
  if (error || !data) {
    console.error("create_agent_token failed", { code: error?.code, message: error?.message });
    return { error: error?.message.includes("limit_tokens") ? "Limite de 5 tokens ativos. Revogue um para gerar outro." : "Não conseguimos gerar o token agora. Tente de novo." };
  }
  revalidatePath("/painel/agente");
  return { token: data };
}

export async function revokeToken(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("tokenId"));
  if (!id.success) return;
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_agent_token", { p_token_id: id.data });
  if (error) console.error("revoke_agent_token failed", { code: error.code, message: error.message });
  revalidatePath("/painel/agente");
}

export type SnapshotState = { ok?: boolean; error?: string };

const SNAPSHOT_ERRORS: Record<string, string> = {
  plan_required: "A verificação técnica é liberada nos planos guiados.",
  forbidden: "Você não tem permissão para enviar a verificação desta empresa.",
  rate_limited: "Limite de 30 envios por dia atingido. Tente de novo amanhã.",
};

// The person pastes what the one-liner copied. The same strict contract as the worker's /ingest is checked here and again in the
// database (public.submit_manual_snapshot, which also checks the person's role and plan). Errors never repeat the pasted text.
export async function submitManualSnapshotAction(orgId: string, _prev: SnapshotState, formData: FormData): Promise<SnapshotState> {
  if (!z.uuid().safeParse(orgId).success) return { error: "Não conseguimos enviar. Tente de novo." };
  const parsed = parseManualSnapshot(String(formData.get("payload") ?? ""));
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_manual_snapshot", {
    p_org: orgId,
    p_collector_version: parsed.data.collector_version,
    p_device_ref: parsed.data.device_ref,
    p_collected_at: parsed.data.collected_at,
    p_summary_text: parsed.summaryText,
  });
  if (error) {
    console.error("submit_manual_snapshot failed", { code: error.code });
    const known = Object.keys(SNAPSHOT_ERRORS).find((k) => error.message.includes(k));
    return { error: known ? SNAPSHOT_ERRORS[known] : "Não conseguimos validar esta evidência. Rode o comando de novo e cole o resultado inteiro." };
  }
  revalidatePath("/painel");
  revalidatePath("/painel/agente");
  return { ok: true };
}
