"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type StopState = { done?: boolean; error?: string };

const ids = z.object({ client: z.uuid(), sig: z.string().regex(/^[0-9a-f]{64}$/) });

// The client stops the monthly e-mails. The signature is checked inside the database (public.stop_monitoring_by_link),
// which also erases the client's e-mail. Idempotent: pressing twice is fine.
export async function stopMonitoring(client: string, sig: string): Promise<StopState> {
  const parsed = ids.safeParse({ client, sig });
  if (!parsed.success) return { error: "Este link não é válido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("stop_monitoring_by_link", { p_client: parsed.data.client, p_sig: parsed.data.sig });
  if (error) {
    console.error("stop_monitoring_by_link failed", { code: error.code });
    return { error: "Não conseguimos concluir agora. Tente de novo em alguns minutos." };
  }
  return data === "stopped" ? { done: true } : { error: "Este link não é válido." };
}
