import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

// Cookie with the company a broker is working on (a broker can run several client diagnostics from one account).
export const ORG_COOKIE = "snt_org";

type OrgRow = { id: string; partnerId: string | null };

// `rows` come most recent first. A chosen company only counts if the user really belongs to it.
// A broker with nothing chosen lands on its OWN company (the one not tied to a portfolio), never on a client;
// without one it gets null and is sent to create it.
export function chooseOrgId(preferred: string | null | undefined, rows: OrgRow[], isPartner: boolean): string | null {
  if (preferred && rows.some((r) => r.id === preferred)) return preferred;
  if (isPartner) return rows.find((r) => r.partnerId === null)?.id ?? null;
  return rows[0]?.id ?? null;
}

async function loadRows(supabase: SupabaseClient, userId: string): Promise<OrgRow[]> {
  const { data } = await supabase
    .from("memberships")
    .select("org_id, organizations(partner_id)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  return (data ?? []).map((m) => {
    const org = m.organizations as unknown as { partner_id: string | null } | { partner_id: string | null }[] | null;
    const one = Array.isArray(org) ? org[0] : org;
    return { id: m.org_id as string, partnerId: one?.partner_id ?? null };
  });
}

export async function isPartnerUser(supabase: SupabaseClient, userId: string): Promise<boolean> {
  const { count } = await supabase.from("partner_members").select("partner_id", { count: "exact", head: true }).eq("user_id", userId);
  return !!count && count > 0;
}

// The signed-in user's company: the one they chose (brokers), otherwise the most recent (regular users) or their own
// (brokers). RLS also lets staff read every company, so "latest row" queries must always be pinned to this id.
// Memberships, the chosen-company cookie and broker status are independent: they load together, and the broker
// flag is returned so callers (the dashboard) don't ask for it a second time.
export async function resolveOrg(supabase: SupabaseClient, userId: string): Promise<{ orgId: string | null; isPartner: boolean }> {
  const [rows, jar, isPartner] = await Promise.all([loadRows(supabase, userId), cookies(), isPartnerUser(supabase, userId)]);
  const preferred = jar.get(ORG_COOKIE)?.value;
  const chosen = preferred && rows.some((r) => r.id === preferred) ? preferred : null;
  return { orgId: chooseOrgId(chosen, rows, chosen ? false : isPartner), isPartner };
}

export async function currentOrgId(supabase: SupabaseClient, userId: string): Promise<string | null> {
  return (await resolveOrg(supabase, userId)).orgId;
}

// A broker's own company (not a client), if it already created one.
export async function ownOrgId(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const rows = await loadRows(supabase, userId);
  return rows.find((r) => r.partnerId === null)?.id ?? null;
}
