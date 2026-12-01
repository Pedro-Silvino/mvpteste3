import { createClient } from "@supabase/supabase-js";
import type { BillingStatus, BillingStore } from "./webhook";

// Service role stays on the server. The webhook has no user session, so RLS would hide every row.
export function billingStore(): BillingStore {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("billing_not_configured");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  return {
    async seenEvent(eventId) {
      const { data, error } = await db.from("billing_events").select("event_id").eq("event_id", eventId).maybeSingle();
      if (error) throw error;
      return !!data;
    },
    async rememberEvent(eventId) {
      const { error } = await db.from("billing_events").insert({ event_id: eventId });
      if (error && error.code !== "23505") throw error;
    },
    async findSubscription(asaasSubscriptionId) {
      const { data, error } = await db
        .from("billing_subscriptions")
        .select("org_id, plan")
        .eq("asaas_subscription_id", asaasSubscriptionId)
        .maybeSingle();
      if (error) throw error;
      if (!data || (data.plan !== "core" && data.plan !== "pro")) return null;
      return { orgId: data.org_id, plan: data.plan };
    },
    async setPlan(orgId, plan, status: BillingStatus) {
      const { error: planError } = await db.from("organizations").update({ plan }).eq("id", orgId);
      if (planError) throw planError;
      const { error: subError } = await db
        .from("billing_subscriptions")
        .update({ status, updated_at: new Date().toISOString() })
        .eq("org_id", orgId);
      if (subError) throw subError;
    },
  };
}
