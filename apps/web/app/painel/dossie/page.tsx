import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDateTime } from "@/lib/assessment-data";
import { getPainel } from "@/lib/painel-data";
import { createClient } from "@/lib/supabase/server";
import { canUseVault } from "@/lib/vault";
import { AutoRefresh } from "../../resultado/auto-refresh";
import { Card, LockedCard, PageHeader } from "../ui";
import { RequestButton } from "./request-button";

export const metadata = { title: "Dossiê de ciberseguro — Sentinela" };

export default async function DossiePage() {
  const p = await getPainel();
  const allowed = canUseVault(p.org.plan);
  let dossiers: { id: string; created_at: string; sha256: string }[] = [];
  let busy = false;
  let failed = false;
  if (allowed) {
    const supabase = (await createClient()) as unknown as SupabaseClient;
    const since = new Date(Date.now() - 3600 * 1000).toISOString();
    const [{ data: reports }, { data: jobs }] = await Promise.all([
      supabase.from("reports").select("id, created_at, sha256").eq("org_id", p.org.id).eq("kind", "dossie").order("created_at", { ascending: false }).limit(20),
      supabase.from("jobs").select("status, created_at").eq("org_id", p.org.id).eq("kind", "dossie").gte("created_at", since).order("created_at", { ascending: false }).limit(1),
    ]);
    dossiers = reports ?? [];
    busy = jobs?.[0]?.status === "pendente" || jobs?.[0]?.status === "rodando";
    failed = jobs?.[0]?.status === "erro";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dossiê de ciberseguro"
        subtitle="Um resumo de 2 páginas para a seguradora: MFA, backup e restauração, continuidade e atualizações, cada um com a situação dos controles e as evidências do cofre."
      />
      {!allowed ? (
        <LockedCard
          title="Prepare o que a seguradora vai pedir"
          text="O dossiê usa o cofre de evidências, que faz parte dos planos com cofre. Fale com a DataDops para uma proposta sob medida."
        />
      ) : (
        <>
          {busy && <AutoRefresh everyMs={3000} />}
          <Card className="max-w-2xl">
            <h2 className="text-lg font-bold text-n1">Gerar dossiê</h2>
            <p className="mt-1 text-sm text-muted">
              Usa o seu último diagnóstico e as evidências guardadas no cofre. O arquivo sai com a data e um código de autenticidade (SHA-256). É um retrato do ambiente: as declarações feitas à seguradora são de responsabilidade da empresa.
            </p>
            <div className="mt-4">
              <RequestButton busy={busy} />
            </div>
            {failed && !busy && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">Não conseguimos gerar o último dossiê. Tente de novo; se continuar, fale com a equipe DataDops.</p>
            )}
          </Card>
          <Card>
            <h2 className="text-lg font-bold text-n1">Dossiês gerados ({dossiers.length})</h2>
            {dossiers.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Nenhum dossiê ainda.</p>
            ) : (
              <ul className="mt-3 divide-y divide-line text-sm">
                {dossiers.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-semibold text-n1">Gerado em {formatDateTime(d.created_at)}</p>
                      <p className="font-mono text-xs text-muted" title={d.sha256}>SHA-256 do arquivo {d.sha256.slice(0, 16)}…</p>
                    </div>
                    <a href={`/painel/dossie/arquivo?id=${d.id}`} className="btn-secondary px-4 text-sm">Baixar PDF</a>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
