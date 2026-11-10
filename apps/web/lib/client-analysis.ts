import { limitErrorMessage, type Quota } from "./limits";

type Rpc = (name: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;

// Friendly check BEFORE a client company is created (creating one enqueues a public scan, which costs). The database is the
// final authority: register_client and generate_client_analysis count under a lock, so a race still cannot pass the limit.
export async function precheckClientAnalysis(rpc: Rpc, ownerOrg: string): Promise<{ error?: string }> {
  const { data, error } = await rpc("analysis_quota", { p_owner: ownerOrg });
  if (error || !data) return { error: limitErrorMessage(error?.message) };
  const q = data as Quota;
  if (!q.configured) return { error: limitErrorMessage("config_required") };
  if (q.kind === "consult") return { error: limitErrorMessage("consult_required") };
  if (q.clients_limit !== null && q.clients_used >= q.clients_limit) return { error: limitErrorMessage("client_limit") };
  if (q.remaining !== null && q.remaining <= 0) return { error: limitErrorMessage(q.kind === "trial" ? "trial_exhausted" : "monthly_limit") };
  return {};
}
