"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { normalizeFrameworks } from "@/lib/frameworks";
import { ORG_COOKIE } from "@/lib/org";
import { normalizePartnerCode, PARTNER_COOKIE } from "@/lib/partner";
import { resolveProfile } from "@/lib/profiles";
import { clientIp, createOrgErrorMessage } from "@/lib/request";
import { captchaOptions, CAPTCHA_REQUIRED_MESSAGE, missingCaptcha, TURNSTILE_FIELD } from "@/lib/turnstile";
import { createClient } from "@/lib/supabase/server";
import { authErrorMessage } from "@/lib/validation/auth";
import { organizationSchema, SECTORS } from "@/lib/validation/organization";

export type FormState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  values?: Record<string, string>;
};

const FIELDS = ["domain", "sector"] as const;
const SECTOR_VALUES = SECTORS.map((s) => s.value) as [string, ...string[]];

export async function createOrganization(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = Object.fromEntries(
    [...FIELDS, "acceptTerms"].map((k) => [k, formData.get(k) ?? undefined]),
  );
  const values = Object.fromEntries(FIELDS.map((k) => [k, String(raw[k] ?? "")]));

  const parsed = organizationSchema.safeParse(raw);
  const sector = z.enum(SECTOR_VALUES, { message: "Escolha a atividade da empresa." }).safeParse(raw.sector);
  if (!parsed.success || !sector.success) {
    const fieldErrors = parsed.success ? {} : z.flattenError(parsed.error).fieldErrors;
    return { fieldErrors: { ...fieldErrors, ...(sector.success ? {} : { sector: [sector.error.issues[0].message] }) }, values };
  }

  const ip = clientIp(await headers());
  const supabase = await createClient(ip ? { "x-forwarded-for": ip } : undefined);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Diagnostic comes before sign-up: no session yet -> anonymous one (real auth.uid, so RLS and
  // the RPC work unchanged). It becomes a permanent account later, at /conta. Created only here,
  // after the form validated, so merely visiting /comecar never creates users.
  if (!user) {
    const captchaToken = String(formData.get(TURNSTILE_FIELD) ?? "");
    if (missingCaptcha(captchaToken)) return { error: CAPTCHA_REQUIRED_MESSAGE, values };
    const options = captchaOptions(captchaToken);
    const { error: anonError } = await supabase.auth.signInAnonymously(options && { options });
    if (anonError) {
      console.error("signInAnonymously failed", { code: anonError.code, status: anonError.status });
      return { error: authErrorMessage(anonError.code, anonError.status), values };
    }
  }

  const cookieStore = await cookies();
  const partner = normalizePartnerCode(cookieStore.get(PARTNER_COOKIE)?.value);

  const { data: orgId, error } = await supabase.rpc("create_organization", {
    p_name: parsed.data.domain, // placeholder until the owner fills in the company name
    p_cnpj: "",
    p_domain: parsed.data.domain,
    // Optional in the table (nullable); the generated RPC types don't mark them as such.
    p_sector: sector.data, // atividade da empresa, escolhida no cadastro
    p_employees_range: null as unknown as string,
    p_partner_code: partner ?? "",
    p_terms_version: process.env.TERMS_VERSION ?? "1.0",
  });

  if (error) {
    // Internal log only: error code/message from Postgres, no form data or e-mail.
    console.error("create_organization failed", { code: error.code, message: error.message });
    return { error: createOrgErrorMessage(error.message), values };
  }

  // Optional consent to share the diagnostic with the broker who referred this company (revocable in the panel).
  if (partner && orgId && formData.get("sharePartner") === "on") {
    const { error: shareError } = await supabase.rpc("grant_partner_share", { p_org: orgId });
    if (shareError) console.error("grant_partner_share failed", { code: shareError.code, message: shareError.message });
  }

  // Destination profile chosen on /para/[perfil] (E1). Best effort: without it the product is the current version.
  // A atividade "cartório" leva ao perfil de cartório mesmo quando a pessoa não entrou por essa porta.
  const profile = resolveProfile(formData.get("perfil")) ?? (sector.data === "cartorio" ? resolveProfile("cartorio") : null);
  if (profile && orgId) {
    const { error: profileError } = await supabase.rpc("set_org_profile", { p_org: orgId, p_profile: profile.id });
    if (profileError) console.error("set_org_profile failed", { code: profileError.code, message: profileError.message });
  }

  // Frameworks de avaliação marcados no cadastro (LGPD sempre). Melhor esforço: sem isso vale a regra da porta de entrada.
  if (orgId) {
    const { error: fwError } = await supabase.rpc("set_org_frameworks", { p_org: orgId, p_frameworks: normalizeFrameworks(formData.getAll("frameworks")) });
    if (fwError) console.error("set_org_frameworks failed", { code: fwError.code });
  }

  cookieStore.delete(PARTNER_COOKIE);
  cookieStore.delete(ORG_COOKIE); // a broker creating its own company stops acting as a client
  redirect("/diagnostico");
}
