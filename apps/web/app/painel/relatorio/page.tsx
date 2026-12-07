import { FREE_RETENTION_TEXT, REPORT_SINGLE_PRICE_CENTS } from "@/lib/offer";
import { hasReportUnlock } from "@/lib/billing/unlock";
import { billingEnabled } from "@/lib/billing/env";
import { createClient } from "@/lib/supabase/server";
import { formatBRL } from "@/lib/pricing";
import { formatDateTime } from "@/lib/assessment-data";
import { getPainel } from "@/lib/painel-data";
import { planName } from "@/lib/plans";
import { bandFor } from "@/lib/result";
import { DownloadButton } from "../../resultado/download-button";
import { ScoreRing } from "../score-ring";
import { PixCheckout } from "../checkout-pix";
import { Card, LockedCard, PageHeader } from "../ui";

export const metadata = { title: "Relatório — Sentinela" };

const ERRORS: Record<string, string> = {
  download: "Não conseguimos preparar o download agora. Tente de novo em instantes.",
  "sem-relatorio": "O relatório ainda não está disponível. Aguarde alguns instantes.",
};

const KIND_LABEL = (kind: string, path: string) =>
  kind === "mensal"
    ? "Relatório mensal"
    : kind === "completo"
      ? "Diagnóstico completo, com dados do coletor"
      : path.endsWith("-completo.pdf")
        ? "Diagnóstico completo (respostas)"
        : "Diagnóstico gratuito";

export default async function RelatorioPage({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  const p = await getPainel();
  const unlocked = !p.guided && (await hasReportUnlock(await createClient(), p.org.id));
  const completo = unlocked ? p.history.find((h) => h.kind === "completo") ?? p.history.find((h) => h.kind === "express" && h.storage_path.endsWith("-completo.pdf")) : undefined;
  const score = p.score as number;
  const band = bandFor(score);
  const FREE = ["Nota de maturidade e faixa", "Quantos controles atendem, estão parciais ou sem dado", "Nota da checagem pública do e-mail e do site", "Tipos de ataque, prejuízo possível e oportunidades"];
  const FULL = ["Tudo do relatório gratuito", "Lista de lacunas, uma a uma, com o passo a passo para corrigir", "Resultado detalhado de cada checagem pública", "Os 12 controles com a situação de cada um"];

  return (
    <div className="space-y-5">
      <PageHeader title="Relatório" subtitle="O seu diagnóstico fica guardado aqui, junto com as respostas que deram origem a ele." />
      {!p.paid && (
        <p role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {FREE_RETENTION_TEXT}
        </p>
      )}

      <Card>
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing score={score} color={band.color} size={128} stroke={12} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full px-3 py-1 text-sm font-bold text-white" style={{ backgroundColor: band.color }}>
                {band.label}
              </span>
              <span className="rounded-full border border-teal px-3 py-0.5 text-xs font-semibold text-teal-strong">Autoavaliado</span>
            </div>
            <p className="mt-2 text-sm text-muted">
              Diagnóstico Express de {p.org.domain ?? p.org.name}, guardado em{" "}
              <b className="text-n1">{p.savedOn ? formatDateTime(p.savedOn) : "—"}</b>.
              {p.scan && <> Checagem pública feita em {formatDateTime(p.scan.collectedAt)}.</>}
            </p>
            <p className="mt-1 text-sm text-muted">
              Formato do arquivo: <b className="text-n1">{p.guided ? "relatório completo" : "relatório gratuito"}</b> (plano {planName(p.org.plan)}).
            </p>
            <div className="mt-4">
              <DownloadButton compact />
            </div>
            {erro && ERRORS[erro] && (
              <p role="alert" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {ERRORS[erro]}
              </p>
            )}
          </div>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <h2 className="text-lg font-bold text-n1">Relatório gratuito</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink">
            {FREE.map((i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className="text-teal-strong">✓</span>
                {i}
              </li>
            ))}
          </ul>
        </Card>
        <Card className={p.guided ? "" : "opacity-80"}>
          <h2 className="text-lg font-bold text-n1">Relatório completo {p.guided ? "" : "· plano Médio"}</h2>
          <ul className="mt-3 space-y-2 text-sm text-ink">
            {FULL.map((i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className={p.guided ? "text-teal-strong" : "text-muted"}>{p.guided ? "✓" : "•"}</span>
                {i}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {p.paid && p.history.length > 0 && (
        <Card>
          <h2 className="text-lg font-bold text-n1">Histórico de relatórios</h2>
          <ul className="mt-3 divide-y divide-line">
            {p.history.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-semibold text-n1">{KIND_LABEL(h.kind, h.storage_path)}</p>
                  <p className="text-xs text-muted">{formatDateTime(h.created_at)}</p>
                </div>
                <a href={`/painel/relatorio/arquivo?id=${h.id}`} aria-label={`Baixar PDF: ${KIND_LABEL(h.kind, h.storage_path)}, ${formatDateTime(h.created_at)}`} className="text-xs font-semibold text-teal-strong hover:underline">
                  Baixar PDF
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!p.guided && (
        <Card className="border-teal/40 bg-ice/40">
          <p className="eyebrow">Sem assinar</p>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-xl">
              <h2 className="text-lg font-bold text-n1">
                Relatório completo avulso · <span className="font-display">{formatBRL(REPORT_SINGLE_PRICE_CENTS)}</span>
              </h2>
              <p className="mt-1 text-sm text-muted">Um PDF com todas as lacunas, como resolver cada uma e o resultado de cada checagem pública. Pagamento único, sem assinatura.</p>
              <p className="mt-1 text-xs text-muted">
                {billingEnabled()
                  ? "Pagamento por Pix. O download fica liberado por 30 dias. Para ver o passo a passo dentro da plataforma, escolha um plano."
                  : "O pagamento avulso ainda não está ligado. Para ver o passo a passo dentro da plataforma agora, escolha um plano."}
              </p>
            </div>
            <div className="w-full sm:w-64">
              {completo ? (
                <a href={`/painel/relatorio/arquivo?id=${completo.id}`} className="btn-primary w-full">
                  Baixar o relatório completo
                </a>
              ) : billingEnabled() ? (
                <PixCheckout mode="relatorio" orgId={p.org.id} label={`Pagar ${formatBRL(REPORT_SINGLE_PRICE_CENTS)} por Pix`} />
              ) : (
                <button type="button" disabled className="btn-secondary">
                  Em breve
                </button>
              )}
            </div>
          </div>
        </Card>
      )}

      {!p.guided && (
        <LockedCard
          title="Receba o relatório completo"
          text="Com o plano Médio o mesmo botão de download entrega o relatório com todas as lacunas e como resolver."
        />
      )}
    </div>
  );
}
