import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

// Cookie with the company a broker is working on (a broker can run several client diagnostics from one account).
export const ORG_COOKIE = "snt_org";

// `ids` come most recent first. A chosen company only counts if the user really belongs to it.
export function chooseOrgId(preferred: string | null | undefined, ids: string[]): string | null {
  if (preferred && ids.includes(preferred)) return preferred;
  return ids[0] ?? null;
}

// The signed-in user's company: the one they chose (brokers), otherwise the most recent. RLS also lets staff read
// every company, so "latest row" queries must always be pinned to this id instead of relying on RLS to scope them.
export async function currentOrgId(supabase: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await supabase
    .from("memberships")
    .select("org_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  const preferred = (await cookies()).get(ORG_COOKIE)?.value;
  return chooseOrgId(
    preferred,
    (data ?? []).map((m) => m.org_id as string),
  );
}
