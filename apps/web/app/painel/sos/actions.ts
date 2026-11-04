"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { incidentErrorMessage } from "@/lib/validation/incident";
import { buildSosDescription, sosSchema } from "@/lib/sos";
import { createClient } from "@/lib/supabase/server";

export type SosResult = { ok: true; chamado: string } | { ok: false; error: string };

// Opens the SOS call from the light questionnaire. The RPC validates membership and the 3-per-hour limit; the worker then
// sends the full summary to the team's WhatsApp (and a short e-mail).
export async function openIncidentGuided(orgId: string, answers: unknown): Promise<SosResult> {
  if (!z.uuid().safeParse(orgId).success) return { ok: false, error: "Não conseguimos abrir o chamado. Tente de novo." };
  const parsed = sosSchema.safeParse(answers);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Confira as respostas." };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_incident", { p_org: orgId, p_description: buildSosDescription(parsed.data) });
  if (error || !data) {
    console.error("open_incident failed", { code: error?.code, message: error?.message });
    return { ok: false, error: incidentErrorMessage(error?.message) };
  }
  revalidatePath("/painel/sos");
  return { ok: true, chamado: String(data).slice(0, 8) };
}
