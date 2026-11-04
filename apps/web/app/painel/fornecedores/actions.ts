"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { currentOrgId } from "@/lib/org";
import { appUrl } from "@/lib/partner-session";
import { createClient } from "@/lib/supabase/server";
import { inviteLink, vendorFormSchema } from "@/lib/vendor";

export type ActionResult = { ok: true } | { ok: false; error: string };
export type InviteResult = { ok: true; link: string } | { ok: false; error: string };

async function session() {
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const orgId = await currentOrgId(supabase, user.id);
  return orgId ? { supabase, orgId } : null;
}

function message(error: { code?: string; message?: string }): string {
  if (error.message === "plan_required") return "O módulo de fornecedores faz parte do plano com gestão da cadeia. Fale com a DataDops.";
  if (error.message === "forbidden") return "Você não tem permissão para fazer isso.";
  if (error.message === "limit_vendors") return "Você chegou ao limite de 200 fornecedores.";
  if (error.code === "23505") return "Este fornecedor (domínio) já está cadastrado.";
  return "Não foi possível concluir agora. Tente de novo em instantes.";
}

export async function addVendor(formData: FormData): Promise<ActionResult> {
  const parsed = vendorFormSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, error: "Confira a razão social, o CNPJ, o e-mail, o domínio do site e a criticidade." };
  const s = await session();
  if (!s) return { ok: false, error: "Entre na sua conta para continuar." };
  const v = parsed.data;
  const { error } = await s.supabase.rpc("add_vendor", {
    p_org: s.orgId,
    p_name: v.name,
    p_domain: v.domain,
    p_criticality: v.criticality,
    p_cnpj: v.cnpj,
    p_email: v.email,
  });
  if (error) {
    console.error("add_vendor failed", { code: error.code, message: error.message });
    return { ok: false, error: message(error) };
  }
  return { ok: true };
}

// The link is shown once: only the hash of the token is kept in the database.
export async function inviteVendor(vendorId: string): Promise<InviteResult> {
  if (!z.uuid().safeParse(vendorId).success) return { ok: false, error: "Fornecedor inválido." };
  const s = await session();
  if (!s) return { ok: false, error: "Entre na sua conta para continuar." };
  const { data, error } = await s.supabase.rpc("create_vendor_assessment", { p_vendor: vendorId });
  if (error || typeof data !== "string") {
    console.error("create_vendor_assessment failed", { code: error?.code, message: error?.message });
    return { ok: false, error: error ? message(error) : "Não foi possível gerar o convite." };
  }
  return { ok: true, link: inviteLink(await appUrl(), data) };
}
