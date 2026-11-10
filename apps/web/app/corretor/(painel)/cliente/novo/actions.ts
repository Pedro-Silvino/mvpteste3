"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { precheckClientAnalysis } from "@/lib/client-analysis";
import { limitErrorMessage } from "@/lib/limits";
import { ORG_COOKIE, ownOrgId } from "@/lib/org";
import { requirePartner } from "@/lib/partner-session";
import { clientIp, createOrgErrorMessage } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { organizationSchema } from "@/lib/validation/organization";

export type ClientFormState = { error?: string; fieldErrors?: Partial<Record<string, string[]>>; values?: Record<string, string> };

// The broker runs the diagnostic for a client: a new company linked to the broker's portfolio, with the broker as owner.
// Sharing with the broker is on from the start because the broker is the one filling it in; the client can be added later.
export async function startClientDiagnostic(_prev: ClientFormState, formData: FormData): Promise<ClientFormState> {
  const values = { domain: String(formData.get("domain") ?? "") };
  const parsed = organizationSchema.safeParse({ domain: formData.get("domain") ?? undefined, acceptTerms: formData.get("acceptTerms") ?? undefined });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  if (formData.get("authorized") !== "on") return { fieldErrors: { authorized: ["Confirme que o cliente autorizou."] }, values };

  const { overview, user } = await requirePartner();
  const ip = clientIp(await headers());
  const supabase = await createClient(ip ? { "x-forwarded-for": ip } : undefined);

  // Limits first (E2): creating the client company enqueues a public scan, so refuse BEFORE creating it. The database still
  // counts under a lock in register_client and generate_client_analysis, so a race cannot pass the limit.
  const ownerOrg = await ownOrgId(supabase, user.id);
  if (!ownerOrg) redirect("/comecar");
  const pre = await precheckClientAnalysis((name, args) => supabase.rpc(name as never, args as never), ownerOrg);
  if (pre.error) return { error: pre.error, values };
  const { data: orgId, error } = await supabase.rpc("create_organization", {
    p_name: parsed.data.domain,
    p_cnpj: "",
    p_domain: parsed.data.domain,
    p_sector: null as unknown as string,
    p_employees_range: null as unknown as string,
    p_partner_code: overview.partner.code,
    p_terms_version: process.env.TERMS_VERSION ?? "1.0",
  });
  if (error || !orgId) {
    console.error("partner create_organization failed", { code: error?.code, message: error?.message });
    return { error: createOrgErrorMessage(error?.message), values };
  }
  const termsVersion = process.env.TERMS_VERSION ?? "1.0";
  const { error: registerError } = await supabase.rpc("register_client", { p_owner: ownerOrg, p_client: orgId });
  if (registerError) {
    console.error("register_client failed", { code: registerError.code, message: registerError.message });
    return { error: limitErrorMessage(registerError.message), values };
  }
  // The broker declares that the client authorized the analysis (checkbox above); the database records who, when and which text version.
  const { error: generateError } = await supabase.rpc("generate_client_analysis", {
    p_owner: ownerOrg,
    p_client: orgId,
    p_mode: "parceiro",
    p_client_authorized: true,
    p_auth_version: termsVersion,
  });
  if (generateError) {
    console.error("generate_client_analysis failed", { code: generateError.code, message: generateError.message });
    return { error: limitErrorMessage(generateError.message), values };
  }
  const { error: shareError } = await supabase.rpc("grant_partner_share", { p_org: orgId });
  if (shareError) console.error("grant_partner_share failed", { code: shareError.code, message: shareError.message });

  (await cookies()).set(ORG_COOKIE, orgId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, secure: process.env.NODE_ENV === "production" });
  redirect("/diagnostico");
}
