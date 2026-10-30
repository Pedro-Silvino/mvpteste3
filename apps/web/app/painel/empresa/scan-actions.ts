"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { currentOrgId } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";

export type ScanAuthResult = { ok: true } | { ok: false; error: string };

// Signs the authorization for the port check (CLAUDE.md §4.10). Only the owner can; the database records who and when.
export async function signActiveScan(accepted: boolean): Promise<ScanAuthResult> {
  if (!accepted) return { ok: false, error: "Marque a caixa para confirmar a autorização." };
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return { ok: false, error: "Salve a sua conta com e-mail e senha antes de autorizar." };
  const orgId = await currentOrgId(supabase, user.id);
  if (!orgId) return { ok: false, error: "Empresa não encontrada." };
  const { error } = await supabase.rpc("sign_active_scan", { p_org: orgId });
  if (error) {
    console.error("sign_active_scan failed", { code: error.code, message: error.message });
    return { ok: false, error: error.message === "forbidden" ? "Só o dono da empresa pode autorizar." : "Não foi possível registrar a autorização agora." };
  }
  revalidatePath("/painel/empresa");
  return { ok: true };
}
