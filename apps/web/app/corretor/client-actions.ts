"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ORG_COOKIE, ownOrgId } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";

const COOKIE = { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 } as const;

// Broker steps into one of the client companies it owns (works the client's part: questionnaire, evidence, plans).
export async function openClientCompany(formData: FormData) {
  const orgId = String(formData.get("orgId") ?? "");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) redirect("/entrar?next=/corretor");
  const { data } = await supabase.from("memberships").select("org_id").eq("user_id", user.id).eq("org_id", orgId).maybeSingle();
  if (!data) redirect("/corretor");
  (await cookies()).set(ORG_COOKIE, orgId, { ...COOKIE, secure: process.env.NODE_ENV === "production" });
  redirect("/painel");
}

export async function leaveClientCompany() {
  (await cookies()).delete(ORG_COOKIE);
  redirect("/corretor");
}

// Broker goes back to its OWN company (diagnostic and plans like any company); creates it first if it does not exist.
export async function openOwnCompany() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) redirect("/entrar?next=/corretor");
  (await cookies()).delete(ORG_COOKIE);
  redirect((await ownOrgId(supabase, user.id)) ? "/painel" : "/comecar");
}
