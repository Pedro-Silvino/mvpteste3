"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { normalizeFrameworks } from "@/lib/frameworks";
import { createClient } from "@/lib/supabase/server";

export type FrameworksState = { ok?: boolean; error?: string };

// Dono ou TI marca os frameworks da avaliação. A LGPD entra sempre; o banco confere de novo (public.set_org_frameworks).
export async function saveFrameworksAction(orgId: string, _prev: FrameworksState, formData: FormData): Promise<FrameworksState> {
  if (!z.uuid().safeParse(orgId).success) return { error: "Não conseguimos salvar. Tente de novo." };
  const frameworks = normalizeFrameworks(formData.getAll("frameworks"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_org_frameworks", { p_org: orgId, p_frameworks: frameworks });
  if (error) {
    console.error("set_org_frameworks failed", { code: error.code });
    return { error: error.message.includes("forbidden") ? "Só o dono ou a TI da empresa podem mudar esta escolha." : "Não conseguimos salvar agora. Tente de novo em alguns minutos." };
  }
  revalidatePath("/painel");
  return { ok: true };
}
