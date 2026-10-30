"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { currentOrgId } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";

export type DossierResult = { ok: true } | { ok: false; error: string };

const MESSAGES: Record<string, string> = {
  plan_required: "O dossiê faz parte dos planos com cofre de evidências. Fale com a DataDops.",
  forbidden: "Só o dono ou a TI da empresa podem pedir o dossiê.",
  rate_limited: "Você pediu vários dossiês seguidos. Tente de novo em uma hora.",
  no_assessment: "Conclua o diagnóstico antes de pedir o dossiê.",
};

// Queues the job; the worker builds the PDF and registers it in `reports` with its SHA-256.
export async function requestDossier(): Promise<DossierResult> {
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Entre na sua conta para continuar." };
  const orgId = await currentOrgId(supabase, user.id);
  if (!orgId) return { ok: false, error: "Empresa não encontrada." };

  const { error } = await supabase.rpc("request_dossier", { p_org: orgId });
  if (error) {
    console.error("request_dossier failed", { code: error.code, message: error.message });
    return { ok: false, error: MESSAGES[error.message] ?? "Não foi possível pedir o dossiê agora. Tente de novo em instantes." };
  }
  revalidatePath("/painel/dossie");
  return { ok: true };
}
