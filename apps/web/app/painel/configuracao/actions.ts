"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { limitErrorMessage } from "@/lib/limits";
import { createClient } from "@/lib/supabase/server";
import { configurationSchema } from "@/lib/validation/configuration";

export type ConfigurationState = { ok?: boolean; error?: string; fieldErrors?: Partial<Record<string, string[]>> };

const FIELDS = ["cnpj", "legalName", "employeesRange", "sector"] as const;

// Quick setup after the account exists (E2). The diagnostic and its report never depend on this; client analysis does.
export async function saveConfiguration(orgId: string, _prev: ConfigurationState, formData: FormData): Promise<ConfigurationState> {
  if (!z.uuid().safeParse(orgId).success) return { error: "Não conseguimos salvar. Tente de novo." };
  const parsed = configurationSchema.safeParse(Object.fromEntries(FIELDS.map((k) => [k, formData.get(k) ?? ""])));
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.rpc("configure_organization", {
    p_org: orgId,
    p_cnpj: parsed.data.cnpj,
    p_legal_name: parsed.data.legalName,
    p_employees_range: parsed.data.employeesRange,
    p_sector: parsed.data.sector,
  });
  if (error) {
    console.error("configure_organization failed", { code: error.code, message: error.message });
    return { error: limitErrorMessage(error.message) };
  }
  revalidatePath("/painel", "layout");
  revalidatePath("/corretor", "layout");
  return { ok: true };
}
