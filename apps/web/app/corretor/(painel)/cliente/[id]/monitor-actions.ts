"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { limitErrorMessage } from "@/lib/limits";
import { ownOrgId } from "@/lib/org";
import { requirePartner } from "@/lib/partner-session";

export type MonitorState = { ok?: boolean; extra?: boolean; error?: string };

const schema = z.object({
  email: z.string().trim().max(254),
  mode: z.enum(["direto", "parceiro"]),
  authorized: z.literal("on", { message: "Confirme que o cliente autorizou o monitoramento." }),
});

// The broker declares the client's authorization; the database records who, when and which text version (E3).
export async function enableMonitoringAction(clientOrg: string, _prev: MonitorState, formData: FormData): Promise<MonitorState> {
  if (!z.uuid().safeParse(clientOrg).success) return { error: "Não conseguimos salvar. Tente de novo." };
  const parsed = schema.safeParse({ email: formData.get("email") ?? "", mode: formData.get("mode") ?? "parceiro", authorized: formData.get("authorized") ?? undefined });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Confira os dados." };

  const { supabase, user } = await requirePartner();
  const owner = await ownOrgId(supabase, user.id);
  if (!owner) return { error: limitErrorMessage("config_required") };
  const { data, error } = await supabase.rpc("enable_monitoring", {
    p_owner: owner,
    p_client: clientOrg,
    p_email: parsed.data.email,
    p_authorized: true,
    p_auth_version: process.env.TERMS_VERSION ?? "1.0",
    p_report_mode: parsed.data.mode,
  });
  if (error) {
    console.error("enable_monitoring failed", { code: error.code, message: error.message });
    return { error: limitErrorMessage(error.message) };
  }
  revalidatePath(`/corretor/cliente/${clientOrg}`);
  return { ok: true, extra: Boolean((data as { extra?: boolean } | null)?.extra) };
}

export async function disableMonitoringAction(clientOrg: string): Promise<void> {
  if (!z.uuid().safeParse(clientOrg).success) return;
  const { supabase, user } = await requirePartner();
  const owner = await ownOrgId(supabase, user.id);
  if (!owner) return;
  const { error } = await supabase.rpc("disable_monitoring", { p_owner: owner, p_client: clientOrg });
  if (error) console.error("disable_monitoring failed", { code: error.code, message: error.message });
  revalidatePath(`/corretor/cliente/${clientOrg}`);
}
