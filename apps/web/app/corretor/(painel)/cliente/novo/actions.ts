"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ORG_COOKIE } from "@/lib/org";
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

  const { overview } = await requirePartner();
  const ip = clientIp(await headers());
  const supabase = await createClient(ip ? { "x-forwarded-for": ip } : undefined);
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
  const { error: shareError } = await supabase.rpc("grant_partner_share", { p_org: orgId });
  if (shareError) console.error("grant_partner_share failed", { code: shareError.code, message: shareError.message });

  (await cookies()).set(ORG_COOKIE, orgId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, secure: process.env.NODE_ENV === "production" });
  redirect("/diagnostico");
}
