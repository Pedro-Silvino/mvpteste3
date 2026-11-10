import type { SupabaseClient } from "@supabase/supabase-js";
import { Card } from "@/app/painel/ui";
import { MonitorForm } from "./monitor-form";

const STATUS_TEXT: Record<string, string> = {
  ativo: "Monitoramento ativo.",
  pausado: "Monitoramento pausado.",
  parado: "O cliente pediu para parar. Só ele pode voltar a autorizar.",
};

// Monthly monitoring of a portfolio client (E3). Soft read: a database without the migration shows nothing.
export async function MonitorCard({ supabase, clientOrg }: { supabase: SupabaseClient; clientOrg: string }) {
  const { data: inPortfolio, error } = await supabase.from("portfolio_clients").select("client_org").eq("client_org", clientOrg).maybeSingle();
  if (error || !inPortfolio) return null;
  const { data: m } = await supabase.from("monitored_clients").select("status, report_mode, is_extra").eq("client_org", clientOrg).maybeSingle();
  const status = m?.status as string | undefined;
  return (
    <Card>
      <h2 className="text-lg font-bold text-n1">Monitoramento mensal</h2>
      <p className="mt-1 text-sm text-muted">
        Todo mês repetimos a checagem pública do domínio (6 pontos) e mandamos o relatório. O aviso só sai quando algo muda.
        {status ? ` ${STATUS_TEXT[status] ?? ""}` : ""}
        {m?.is_extra ? " Este cliente está registrado como extra no seu plano." : ""}
      </p>
      {status !== "parado" && (
        <div className="mt-4">
          <MonitorForm clientOrg={clientOrg} active={status === "ativo"} mode={(m?.report_mode as "direto" | "parceiro") ?? "parceiro"} />
        </div>
      )}
    </Card>
  );
}
