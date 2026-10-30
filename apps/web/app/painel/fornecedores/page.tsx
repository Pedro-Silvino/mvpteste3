import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDateTime } from "@/lib/assessment-data";
import { getPainel } from "@/lib/painel-data";
import { createClient } from "@/lib/supabase/server";
import { canUseTprm, chainScore, CRITICALITY_LABEL } from "@/lib/vendor";
import { Card, LockedCard, PageHeader } from "../ui";
import { InviteButton } from "./invite-button";
import { VendorForm } from "./vendor-form";

export const metadata = { title: "Fornecedores — Sentinela" };

type Vendor = {
  id: string;
  name: string;
  domain: string;
  criticality: keyof typeof CRITICALITY_LABEL;
  status: string;
  tprm_score: number | null;
  last_assessed_at: string | null;
};

const STATUS: Record<string, { label: string; cls: string }> = {
  convidado: { label: "Convite gerado", cls: "bg-slate-100 text-slate-600" },
  em_andamento: { label: "Respostas recebidas, em análise", cls: "bg-ice text-n3" },
  concluido: { label: "Avaliado", cls: "bg-amber-100 text-amber-800" },
  homologado: { label: "Homologado", cls: "bg-green-100 text-green-800" },
  reprovado: { label: "Não homologado", cls: "bg-red-100 text-red-800" },
};

export default async function FornecedoresPage() {
  const p = await getPainel();
  const allowed = canUseTprm(p.org.plan);
  let vendors: Vendor[] = [];
  if (allowed) {
    const supabase = (await createClient()) as unknown as SupabaseClient;
    const { data } = await supabase
      .from("vendor_organizations")
      .select("id, name, domain, criticality, status, tprm_score, last_assessed_at")
      .eq("organization_id", p.org.id)
      .order("created_at", { ascending: false })
      .limit(200);
    vendors = (data ?? []) as Vendor[];
  }
  const chain = chainScore(vendors);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fornecedores"
        subtitle="Cadastre quem tem acesso aos seus dados ou sistemas, envie o questionário por um link e acompanhe a nota de cada um. A nota combina as respostas dele, as provas anexadas e a checagem pública do site e do e-mail."
      />
      {!allowed ? (
        <LockedCard
          title="Acompanhe a segurança de quem trabalha com você"
          text="A gestão de fornecedores faz parte do plano com cadeia de terceiros. Fale com a DataDops para uma proposta sob medida."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Fornecedores</p>
              <p className="mt-2 font-display text-4xl font-extrabold text-n1">{vendors.length}</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Homologados</p>
              <p className="mt-2 font-display text-4xl font-extrabold text-n1">{vendors.filter((v) => v.status === "homologado").length}</p>
            </Card>
            <Card>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Nota da cadeia</p>
              <p className="mt-2 font-display text-4xl font-extrabold text-n1">{chain ?? "—"}</p>
              <p className="mt-1 text-xs text-muted">Média ponderada pela dependência de cada um.</p>
            </Card>
          </div>

          <Card className="max-w-3xl">
            <h2 className="mb-4 text-lg font-bold text-n1">Cadastrar fornecedor</h2>
            <VendorForm />
          </Card>

          <Card>
            <h2 className="text-lg font-bold text-n1">Fornecedores cadastrados ({vendors.length})</h2>
            {vendors.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Nenhum fornecedor ainda.</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[44rem] text-left text-sm">
                  <thead className="text-xs uppercase tracking-wide text-muted">
                    <tr>
                      <th className="py-2 pr-3">Fornecedor</th>
                      <th className="py-2 pr-3">Dependência</th>
                      <th className="py-2 pr-3">Situação</th>
                      <th className="py-2 pr-3">Nota</th>
                      <th className="py-2">Convite</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {vendors.map((v) => {
                      const st = STATUS[v.status] ?? STATUS.convidado;
                      return (
                        <tr key={v.id} className="align-top">
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-n1">{v.name}</p>
                            <p className="text-xs text-muted">{v.domain}</p>
                          </td>
                          <td className="py-3 pr-3">{CRITICALITY_LABEL[v.criticality]}</td>
                          <td className="py-3 pr-3">
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.cls}`}>{st.label}</span>
                            {v.last_assessed_at && <p className="mt-1 text-xs text-muted">Avaliado em {formatDateTime(v.last_assessed_at)}</p>}
                          </td>
                          <td className="py-3 pr-3">{v.tprm_score ?? "—"}</td>
                          <td className="py-3">
                            <InviteButton vendorId={v.id} vendorName={v.name} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-4 text-xs text-muted">
              Retrato do que o fornecedor declarou e comprovou e do que a checagem pública enxergou na data da avaliação. Não substitui análise jurídica nem é parecer sobre o fornecedor.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
