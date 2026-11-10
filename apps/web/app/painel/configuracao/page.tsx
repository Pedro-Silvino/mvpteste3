import type { SupabaseClient } from "@supabase/supabase-js";
import { getPainel } from "@/lib/painel-data";
import { quotaSentence, type Quota } from "@/lib/limits";
import { createClient } from "@/lib/supabase/server";
import { Card, PageHeader } from "../ui";
import { ConfigurationForm } from "./form";

export const metadata = { title: "Configuração — Sentinela" };

export default async function ConfiguracaoPage() {
  const p = await getPainel();
  const supabase = (await createClient()) as unknown as SupabaseClient;
  // Soft reads: a database without the E2 migration shows the form without the extra information.
  const { data: row } = await supabase.from("organizations").select("legal_name, configured_at").eq("id", p.org.id).maybeSingle();
  const { data: quota } = await supabase.rpc("analysis_quota", { p_owner: p.org.id });
  const configured = Boolean(row?.configured_at);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Configuração da empresa"
        subtitle="Leva um minuto. O seu diagnóstico e o seu relatório não dependem disto; a análise de clientes e os recursos de parceiro, sim."
      />
      <Card className="max-w-2xl">
        {configured && <p className="mb-4 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">Empresa configurada. Você pode atualizar os dados abaixo.</p>}
        {quota && <p className="mb-4 text-sm text-muted">{quotaSentence(quota as Quota)}</p>}
        <ConfigurationForm
          orgId={p.org.id}
          initial={{
            cnpj: p.org.cnpj ?? "",
            legalName: row?.legal_name ?? "",
            employeesRange: p.org.employees_range ?? "",
            sector: p.org.sector ?? "",
          }}
        />
      </Card>
    </div>
  );
}
