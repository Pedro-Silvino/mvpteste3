import { getPainelCore } from "@/lib/painel-data";
import { bandFor } from "@/lib/result";
import { DownloadButton } from "../resultado/download-button";
import { Block } from "./block-boundary";
import { CriticalAlertBlock, ExposureKpi, FrameworkBlock, Kpi, NextStepsBlock, PlanKpi, RisksBlock, ScanKpi, SummaryBlock } from "./overview-blocks";
import { ScoreRing } from "./score-ring";
import { CardSkeleton, Eyebrow, PageHeader } from "./ui";

// Visão Geral em blocos: o que já está pronto (cabeçalho, nota) aparece na hora; cada cartão que depende de consulta chega
// sozinho, com um esqueleto do mesmo tamanho, e uma falha fica isolada no próprio cartão.
// Ordem: foco (frameworks) > notas > análise em palavras simples > riscos > próximos passos.
export default async function VisaoGeralPage() {
  const p = await getPainelCore();
  const score = p.score as number;
  const band = bandFor(score);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow={<Eyebrow n={1}>Visão geral</Eyebrow>}
        title={
          <>
            Prontidão <em className="accent">Cyber</em>
          </>
        }
        subtitle={`O retrato de segurança de ${p.org.domain ?? p.org.name}, com base nas suas respostas e na checagem pública.`}
        action={<DownloadButton compact />}
      />

      <Block label="Seu foco" fallback={<CardSkeleton lines={3} />}>
        <FrameworkBlock />
      </Block>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Nota de maturidade" hint="Autoavaliada, de 0 a 100">
          <div className="flex items-center gap-4">
            <ScoreRing score={score} color={band.color} size={84} stroke={9} />
            <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ backgroundColor: band.color }}>
              {band.label}
            </span>
          </div>
        </Kpi>
        <Block label="Exposição a ataques" fallback={<CardSkeleton lines={1} />}>
          <ExposureKpi />
        </Block>
        <Block label="Checagem pública" fallback={<CardSkeleton lines={1} />}>
          <ScanKpi />
        </Block>
        <Block label="Seu plano" fallback={<CardSkeleton lines={1} />}>
          <PlanKpi />
        </Block>
      </div>

      <Block label="Alerta crítico" fallback={null}>
        <CriticalAlertBlock />
      </Block>

      <Block label="Análise em palavras simples" fallback={<CardSkeleton lines={4} />}>
        <SummaryBlock />
      </Block>

      <Block label="Riscos" fallback={<CardSkeleton lines={5} />}>
        <RisksBlock />
      </Block>

      <Block label="Próximos passos" fallback={<CardSkeleton lines={3} />}>
        <NextStepsBlock />
      </Block>
    </div>
  );
}
