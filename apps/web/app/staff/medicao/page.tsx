import { Card, PageHeader } from "@/app/painel/ui";
import { parseFunnel, parseRange, share, STEPS, totals } from "@/lib/funnel";
import { requireStaff } from "@/lib/staff";

export const metadata = { title: "Medição por origem — Staff" };

// Funnel by partner and profile (E5): counts only, no personal data. Each company counts once per step.
export default async function MedicaoPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { supabase } = await requireStaff();
  const sp = await searchParams;
  const { from, to } = parseRange(sp.de, sp.ate);
  const { data, error } = await supabase.rpc("staff_funnel", { p_from: from, p_to: to });
  const rows = error ? [] : parseFunnel(data);
  const sum = totals(rows);

  return (
    <div className="space-y-5">
      <PageHeader title="Medição por origem" subtitle="Quantas empresas chegaram a cada etapa, por parceiro e por perfil. Só contagens: nenhum e-mail, IP ou nome." />
      <Card>
        <form className="flex flex-wrap items-end gap-4" method="get">
          <label className="text-sm font-semibold text-n1">
            De
            <input type="date" name="de" defaultValue={from} className="field mt-1" />
          </label>
          <label className="text-sm font-semibold text-n1">
            Até
            <input type="date" name="ate" defaultValue={to} className="field mt-1" />
          </label>
          <button type="submit" className="btn-primary px-6">
            Filtrar
          </button>
        </form>
        {error && <p role="alert" className="mt-3 text-sm text-red-700">Não conseguimos carregar a medição. A migração do funil pode não estar aplicada.</p>}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Funil por origem e perfil</caption>
            <thead>
              <tr className="text-xs uppercase text-muted">
                <th scope="col" className="py-2 pr-3">Origem</th>
                <th scope="col" className="py-2 pr-3">Perfil</th>
                {STEPS.map((s) => (
                  <th key={s.key} scope="col" className="py-2 pr-3">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.origem}/${r.perfil}`} className="border-t border-line">
                  <td className="py-2 pr-3 font-semibold text-n1">{r.origem}</td>
                  <td className="py-2 pr-3">{r.perfil}</td>
                  {STEPS.map((s) => (
                    <td key={s.key} className="py-2 pr-3">
                      {r[s.key]}
                      {s.key !== "iniciou" && <span className="ml-1 text-xs text-muted">({share(r[s.key], r.iniciou)})</span>}
                    </td>
                  ))}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={2 + STEPS.length} className="py-4 text-muted">Sem eventos no período.</td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr className="border-t-2 border-line font-semibold text-n1">
                  <td className="py-2 pr-3" colSpan={2}>Total</td>
                  {STEPS.map((s) => (
                    <td key={s.key} className="py-2 pr-3">
                      {sum[s.key]}
                      {s.key !== "iniciou" && <span className="ml-1 text-xs font-normal text-muted">({share(sum[s.key], sum.iniciou)})</span>}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>
    </div>
  );
}
