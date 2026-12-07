import type { SupabaseClient } from "@supabase/supabase-js";
import { isGuidedPlan, isPaidPlan } from "../plans";

// Quem pode baixar qual PDF do histórico. Plano pago segue a regra de sempre (Simples: resumo e mensais; Médio: todos).
// Sem plano, só quem comprou o relatório completo avulso (e só dentro dos 30 dias) baixa o diagnóstico completo.
export function canDownloadReport(i: { plan: string | null | undefined; unlocked: boolean; kind: string }): boolean {
  if (isPaidPlan(i.plan)) return ["express", "mensal"].includes(i.kind) || isGuidedPlan(i.plan);
  return i.unlocked && ["express", "completo"].includes(i.kind);
}

// A tabela é nova e ainda não está nos tipos gerados: leitura sem tipo. Qualquer falha vale "sem desbloqueio" (nunca libera por engano).
export async function hasReportUnlock(supabase: unknown, orgId: string): Promise<boolean> {
  try {
    const { data } = await (supabase as SupabaseClient)
      .from("report_unlocks")
      .select("id")
      .eq("org_id", orgId)
      .gt("expires_at", new Date().toISOString())
      .limit(1);
    return Array.isArray(data) && data.length > 0;
  } catch {
    return false;
  }
}
