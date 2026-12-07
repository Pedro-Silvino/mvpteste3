import Link from "next/link";
import { formatDateTime } from "@/lib/assessment-data";
import { attentionCount, externalScore10 } from "@/lib/executive";
import { FRAMEWORKS } from "@/lib/frameworks";
import { buildPlainSummaryItems } from "@/lib/plain-summary";
import { getPainelCore, loadAlerts, loadExposure, loadFocus, loadRequest, loadScan } from "@/lib/painel-data";
import { planName } from "@/lib/plans";
import { loadPrices } from "@/lib/pricing-data";
import { startingPriceLine } from "@/lib/pricing";
import { createClient } from "@/lib/supabase/server";
import { countByStatus, openGaps } from "@/lib/result";
import { splitThreats } from "@/lib/threat-lock";
import { LockedThreatCards } from "../_components/threat-section";
import { NextChoice } from "./next-choice";
import { SummaryVisual } from "./summary-visual";
import { Card, CHIP, EmptyState } from "./ui";

// Cada bloco da Visão Geral busca só os próprios dados e é desenhado dentro de um <Block> (esqueleto + isolamento de erro).

const LEVEL_CHIP = { Alto: "tone-bad", Médio: "tone-warn", Baixo: "tone-ok", "Sem dado": "tone-neutral" } as const;
const COUNT_LABEL = { atende: "atendem", parcial: "parciais", nao_atende: "não atendem", sem_dado: "sem dado" } as const;

export function Kpi({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <Card className="flex h-full flex-col">
      <p className="eyebrow !text-muted">{label}</p>
      <div className="mt-2 flex-1">{children}</div>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </Card>
  );
}

export async function ExposureKpi() {
  const { threats } = await loadExposure();
  return (
    <Kpi label="Exposição a ataques" hint="Dos 5 tipos de ataque analisados (médio ou alto)">
      <p className="font-display text-4xl font-extrabold text-n1">
        {attentionCount(threats)}
        <span className="ml-1 text-base font-semibold text-muted">pedem atenção</span>
      </p>
    </Kpi>
  );
}

export async function ScanKpi() {
  const scan = await loadScan();
  const scan10 = externalScore10(scan?.score);
  return (
    <Kpi label="Checagem pública" hint={scan ? `Feita em ${formatDateTime(scan.collectedAt)}` : "Sem leitura ainda: ela roda sozinha e aparece aqui."}>
      <p className="font-display text-4xl font-extrabold text-n1">
        {scan10 ?? "—"}
        {scan10 && <span className="ml-1 text-base font-semibold text-muted">/10</span>}
      </p>
    </Kpi>
  );
}

export async function PlanKpi() {
  const [core, req] = await Promise.all([getPainelCore(), loadRequest()]);
  return (
    <Kpi label="Seu plano" hint={core.guided ? "Processo guiado liberado" : core.paid ? "Monitoramento mensal ativo" : `Planos a partir de ${startingPriceLine([]).split(" · ")[0].replace("Simples ", "")}`}>
      <p className="font-display text-2xl font-extrabold text-n1">{planName(core.org.plan)}</p>
      {req.requestedPlan && <span className="chip tone-warn mt-1">Pedido enviado</span>}
    </Kpi>
  );
}

// Primeira tela: o foco da empresa, já definido no cadastro (atividade + frameworks). Aqui só se mostra; mudar fica em Empresa & Plano.
export async function FrameworkBlock() {
  const { frameworks } = await loadFocus();
  return (
    <Card tour="foco">
      <p className="eyebrow">01 // Seu foco</p>
      <h2 className="mt-1 text-xl font-bold text-n1">O que você precisa resolver agora</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {FRAMEWORKS.filter((f) => frameworks.includes(f.id)).map((f) => (
          <span key={f.id} className="chip tone-info !px-4 !py-1 !text-sm">
            {f.label}
          </span>
        ))}
        <Link href="/painel/empresa" className="link tap ml-1 text-sm">
          Alterar
        </Link>
      </div>
      <p className="mt-2 text-sm text-muted">Escolhido no seu cadastro. A LGPD vale para toda empresa e é a base de tudo o que o Sentinela organiza.</p>
    </Card>
  );
}

// Análise rápida em linguagem de leigo, ilustrada, só com os números que o painel já tem. Sem plano pago, só entram na frase
// os riscos já liberados na prévia (os bloqueados não são citados).
export async function SummaryBlock() {
  const [core, exposure, focus] = await Promise.all([getPainelCore(), loadExposure(), loadFocus()]);
  const counts = countByStatus(exposure.rows);
  const items = buildPlainSummaryItems({
    score: core.score ?? 0,
    counts,
    threats: splitThreats(exposure.threats, core.paid).visible.map((t) => ({ name: t.name, level: t.level })),
    scan10: externalScore10(exposure.scan?.score),
    frameworks: focus.frameworks,
  });
  return (
    <Card>
      <p className="eyebrow">02 // Em palavras simples</p>
      <h2 className="mt-1 text-lg font-bold text-n1">Como a sua empresa está hoje</h2>
      <div className="mt-4">
        <SummaryVisual counts={counts} items={items} />
      </div>
      <p className="mt-4 text-xs text-muted">Retrato na data da coleta. Não é parecer jurídico nem garantia de aceitação por seguradora.</p>
    </Card>
  );
}

// Só aparece se houver alerta crítico aberto; sem alerta, não ocupa espaço.
export async function CriticalAlertBlock() {
  const alerts = (await loadAlerts()).filter((a) => a.severity === "critico");
  if (alerts.length === 0) return null;
  return (
    <Card className="border-red-200 bg-red-50/60">
      <h2 className="text-lg font-bold text-n1">Alerta crítico ({alerts.length})</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {alerts.map((a) => (
          <li key={a.id} className="flex flex-wrap gap-2">
            <span className="min-w-0 flex-1 text-n1">{a.message}</span>
            <span className="text-xs text-muted">{formatDateTime(a.created_at)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export async function RisksBlock() {
  const [core, { rows, threats }] = await Promise.all([getPainelCore(), loadExposure()]);
  const counts = countByStatus(rows);
  const { visible, lockedCount } = splitThreats(threats, core.paid);
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="eyebrow">03 // Riscos</p>
          <h2 className="mt-1 text-lg font-bold text-n1">Riscos a que a empresa está exposta</h2>
        </div>
        <Link href="/painel/riscos" className="text-sm font-semibold text-teal-strong hover:underline">
          Ver detalhes
        </Link>
      </div>
      {threats.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="Ainda não há riscos calculados" text="Eles aparecem assim que o diagnóstico e a checagem pública forem concluídos." href="/painel/respostas" cta="Ver as respostas" />
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {visible.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate font-semibold text-n1">{t.name}</p>
                <p className="truncate text-xs text-muted">{t.loss}</p>
              </div>
              <span className={`chip ${LEVEL_CHIP[t.level]}`}>{t.level === "Sem dado" ? "Sem dado" : `Exposição ${t.level.toLowerCase()}`}</span>
            </li>
          ))}
        </ul>
      )}
      <LockedThreatCards count={lockedCount} />
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4 text-xs font-semibold">
        {(Object.keys(COUNT_LABEL) as (keyof typeof COUNT_LABEL)[]).map((s) => (
          <span key={s} className={`rounded-full px-3 py-1 ${CHIP[s]}`}>
            {counts[s]} {COUNT_LABEL[s]}
          </span>
        ))}
      </div>
    </Card>
  );
}

// Próximos passos como escolha. A lista de lacunas só vai ao navegador em plano guiado (é conteúdo dos planos pagos).
export async function NextStepsBlock() {
  const core = await getPainelCore();
  const { rows } = await loadExposure();
  const gaps = core.guided
    ? openGaps(rows)
        .slice(0, 3)
        .map((g) => ({ id: g.id, name: g.name, why: g.why }))
    : [];
  return (
    <Card tour="proximos">
      <p className="eyebrow">04 // Próximos passos</p>
      <h2 className="mt-1 text-lg font-bold text-n1">Como você quer seguir?</h2>
      <div className="mt-4">
        <NextChoice guided={core.guided} gaps={gaps} plansHref="/painel/planos" priceLine={core.paid ? "" : startingPriceLine(await loadPrices(await createClient()))} />
      </div>
    </Card>
  );
}
