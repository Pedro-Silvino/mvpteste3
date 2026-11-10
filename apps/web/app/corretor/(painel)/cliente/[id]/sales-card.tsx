import { CopyButton } from "@/app/_components/copy-button";
import { Card } from "@/app/painel/ui";
import { formatBRL } from "@/lib/pricing";
import type { ControlStatus } from "@/lib/readiness";
import { brokerSummary, buildMspSheet, MSP_OBJECTIONS } from "@/lib/sales-kit";

type Props = {
  kind: string;
  partnerName: string;
  clientName: string;
  controls: Record<string, ControlStatus | undefined>;
  evidenceControls: string[];
};

// Internal sheet (D50): only the partner sees this. MSP: each gap becomes a service with ready messages and an estimate.
// Broker: the 5 essential answers first, then argument and audit offer. Estimates are hypotheses (config/negocio.json).
export function SalesCard({ kind, partnerName, clientName, controls, evidenceControls }: Props) {
  if (kind === "corretor") {
    const s = brokerSummary(controls, evidenceControls, { cliente: clientName });
    return (
      <Card>
        <h2 className="text-lg font-bold text-n1">Resumo para a cotação (só para você)</h2>
        <p className="mt-1 text-sm text-muted">{s.headline}</p>
        <table className="mt-3 w-full text-left text-sm">
          <caption className="sr-only">Respostas às cinco perguntas essenciais</caption>
          <thead>
            <tr className="text-xs uppercase text-muted">
              <th className="py-1 pr-3">Pergunta</th>
              <th className="py-1 pr-3">Resposta</th>
              <th className="py-1">Prova</th>
            </tr>
          </thead>
          <tbody>
            {s.topAnswers.map((a) => (
              <tr key={a.id}>
                <td className="py-1 pr-3">
                  <span className="font-semibold text-n1">{a.tema}</span>
                  <span className="block text-xs text-muted">{a.texto}</span>
                </td>
                <td className="py-1 pr-3">{a.resposta}</td>
                <td className="py-1">{a.comProva ? "Guardada" : "Pendente"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <h3 className="mt-4 text-sm font-semibold text-n1">Argumentos</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
          {s.arguments.map((a) => (
            <li key={a.texto}>
              {a.texto} <span className="text-xs text-muted">(fonte: {a.fonte ?? a.nota})</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-sm">{s.audit}</p>
      </Card>
    );
  }

  const sheet = buildMspSheet(controls, { cliente: clientName, parceiro: partnerName });
  return (
    <Card>
      <h2 className="text-lg font-bold text-n1">Oportunidades de serviço (só para você)</h2>
      {sheet.gaps.length === 0 ? (
        <p className="mt-1 text-sm text-muted">Nenhuma lacuna aberta neste diagnóstico.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted">
            Estimativa de receita mensal: <b className="text-n1">{formatBRL(sheet.totalMonthlyCents)}</b> (hipótese, a validar com a sua operação). O cliente não vê esta ficha.
          </p>
          <ul className="mt-3 space-y-4">
            {sheet.gaps.map((g) => (
              <li key={g.controlId} className="rounded-lg border border-line p-3">
                <p className="font-semibold text-n1">
                  {g.controlId} · {g.service} <span className="font-normal text-muted">({formatBRL(g.monthlyCents)}/mês, hipótese)</span>
                </p>
                <p className="mt-1 text-sm">{g.pitch}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <CopyButton text={g.whatsapp} label="Copiar WhatsApp" />
                  <CopyButton text={`${g.emailSubject}\n\n${g.emailBody}`} label="Copiar e-mail" />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="mt-4 text-sm font-semibold text-n1">Se o cliente disser…</h3>
      <dl className="mt-1 space-y-2 text-sm">
        {MSP_OBJECTIONS.map((o) => (
          <div key={o.q}>
            <dt className="font-semibold text-n1">{o.q}</dt>
            <dd>{o.a}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
