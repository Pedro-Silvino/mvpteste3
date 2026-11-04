import Link from "next/link";
import { redirect } from "next/navigation";
import base12 from "@/lib/base12.json";
import { formatDateTime } from "@/lib/assessment-data";
import {
  areaAdjustments,
  attentionCount,
  controlsToAdjust,
  executiveSummary,
  externalFindings,
  externalScore10,
  externalVerdict,
  EXTERNAL_SCOPE,
  type CheckStatus,
} from "@/lib/executive";
import { getPainel } from "@/lib/painel-data";
import { bandFor, countByStatus } from "@/lib/result";
import { opportunities } from "@/lib/threats";
import { DownloadButton } from "@/app/resultado/download-button";
import { ExecutiveSeen } from "./executive-seen";
import { ScoreRing } from "@/app/painel/score-ring";

export const metadata = { title: "Relatório executivo — Sentinela" };

const LEVEL = {
  Alto: { chip: "bg-red-100 text-red-800", bar: "#C0392B", width: "90%", label: "Exposição alta" },
  Médio: { chip: "bg-amber-100 text-amber-800", bar: "#D68910", width: "55%", label: "Exposição média" },
  Baixo: { chip: "bg-green-100 text-green-800", bar: "#1E8449", width: "20%", label: "Exposição baixa" },
  "Sem dado": { chip: "bg-slate-100 text-slate-600", bar: "#94A3B8", width: "6%", label: "Sem dado" },
} as const;

const CHECK: Record<CheckStatus, { chip: string; label: string; dot: string }> = {
  ok: { chip: "bg-green-100 text-green-800", label: "Em ordem", dot: "bg-green-500" },
  parcial: { chip: "bg-amber-100 text-amber-800", label: "Atenção", dot: "bg-amber-500" },
  falha: { chip: "bg-red-100 text-red-800", label: "Falha", dot: "bg-red-500" },
  sem_dado: { chip: "bg-slate-100 text-slate-600", label: "Sem dado", dot: "bg-slate-400" },
};

const TONE = {
  good: "border-green-200 bg-green-50 text-green-900",
  warn: "border-amber-200 bg-amber-50 text-amber-900",
  bad: "border-red-200 bg-red-50 text-red-900",
  none: "border-line bg-slate-50 text-n1",
} as const;

const STATUS_BAR = { atende: "#1E8449", parcial: "#D68910", nao_atende: "#C0392B", sem_dado: "#CBD5E1" } as const;
const STATUS_TEXT = { nao_atende: "Não atendem", parcial: "Parciais", sem_dado: "Sem dado", atende: "Já atendem" } as const;

const rise = (i: number) => ({ animationDelay: `${i * 90}ms` });
const RISE = "motion-safe:animate-[rise_0.6s_ease-out_both]";

function Section({ n, title, lead, children }: { n: string; title: string; lead?: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <div className="flex items-start gap-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-n1 font-display text-sm font-extrabold text-sky">{n}</span>
        <div>
          <h2 className="font-display text-2xl font-extrabold tracking-tight text-n1">{title}</h2>
          {lead && <p className="mt-1 max-w-3xl text-sm text-muted">{lead}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export default async function ExecutivoPage() {
  const p = await getPainel();
  if (!p.ready) redirect("/painel"); // still being built: the dashboard shows the progress screen
  const score = p.score as number;
  const band = bandFor(score);
  const counts = countByStatus(p.rows);
  const attention = attentionCount(p.threats);
  const toAdjust = controlsToAdjust(p.rows);
  const total = p.rows.length || 12;
  const scan10 = externalScore10(p.scan?.score);
  const findings = externalFindings(p.scan?.checks);
  const verdict = externalVerdict(p.scan?.score ?? null, p.scan?.checks ?? null);
  const publicToFix = findings.filter((f) => f.status === "falha" || f.status === "parcial");
  const company = p.org.domain ?? p.org.name;

  const areas = areaAdjustments(base12.controles, p.rows);

  return (
    <div className="min-h-screen bg-surface">
      <ExecutiveSeen orgId={p.org.id} />
      <div className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <p className="font-display text-base font-extrabold tracking-wide text-n1">
            SENTINELA <span className="ml-1 text-xs font-semibold text-teal-strong">relatório executivo</span>
          </p>
          <div className="flex items-center gap-2">
            <DownloadButton compact />
            <Link href="/painel" className="btn-primary px-5">
              Ir para o painel
            </Link>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-5xl px-4 py-6 pb-10 sm:px-8 sm:py-8">
    <div className="pb-6">
      {/* Capa */}
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-n1 via-n3 to-[#0B2A40] p-6 text-white shadow-xl shadow-n3/20 sm:p-10">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-teal/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-sky/10 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-8">
          <div className={`max-w-xl ${RISE}`}>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-sky">Relatório executivo · Sentinela by DataDops</p>
            <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-5xl">{company}</h1>
            <p className="mt-2 text-ice">Retrato de segurança digital</p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="rounded-full px-4 py-1.5 text-sm font-bold text-white" style={{ backgroundColor: band.color }}>
                {band.label}
              </span>
              <span className="rounded-full border border-sky/60 px-3 py-1 text-xs font-semibold text-sky">Autoavaliado</span>
              <span className="text-xs text-ice/80">Evidência registrada em {p.savedOn ? formatDateTime(p.savedOn) : "—"}</span>
            </div>
            <p className="mt-5 text-base leading-relaxed text-ice">{executiveSummary({ score, bandLabel: band.label, threats: p.threats, controlsToAdjust: toAdjust, controlsTotal: total })}</p>
          </div>
          <div className={`rounded-[2rem] bg-white p-5 shadow-2xl ${RISE}`} style={rise(2)}>
            <ScoreRing score={score} color={band.color} size={188} stroke={16} />
            <p className="mt-2 text-center text-xs font-semibold uppercase tracking-wide text-muted">Nota de maturidade</p>
          </div>
        </div>
      </header>

      {/* Números principais */}
      <div className="-mt-6 grid gap-3 px-3 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        {[
          { l: "Tipos de ataque que pedem atenção", v: `${attention}`, s: `de ${p.threats.length} · exposição média ou alta` },
          { l: "Controles a ajustar", v: `${toAdjust}`, s: `de ${total} controles` },
          { l: "Pontos públicos a ajustar", v: `${publicToFix.length}`, s: "de 6 verificações" },
          { l: "Checagem pública", v: scan10 ?? "—", s: scan10 ? "de 10 · e-mail e site" : "ainda não concluída" },
        ].map((k, i) => (
          <div key={k.l} className={`rounded-2xl border border-line bg-white p-5 shadow-md shadow-n3/5 ${RISE}`} style={rise(i + 3)}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{k.l}</p>
            <p className="mt-1 font-display text-4xl font-extrabold text-n1">{k.v}</p>
            <p className="text-xs text-muted">{k.s}</p>
          </div>
        ))}
      </div>

      {/* 1. Riscos */}
      <Section n="01" title="Riscos a que a empresa está exposta" lead="Cinco tipos de ataque que atingem pequenas e médias empresas, ordenados do mais para o menos exposto. O nível combina as suas respostas e a checagem pública.">
        <div className="grid gap-4 md:grid-cols-2">
          {p.threats.map((t, i) => {
            const L = LEVEL[t.level];
            return (
              <article key={t.id} className={`flex flex-col rounded-2xl border border-line bg-white p-5 shadow-sm ${RISE}`} style={rise(i)}>
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-lg font-extrabold leading-snug text-n1">{t.name}</h3>
                  <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${L.chip}`}>{L.label}</span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={L.label}>
                  <div className="h-full rounded-full" style={{ width: L.width, backgroundColor: L.bar }} />
                </div>
                <dl className="mt-4 space-y-3 text-sm">
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Como acontece</dt>
                    <dd className="mt-0.5 text-ink">{t.how}</dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">Prejuízo possível</dt>
                    <dd className="mt-0.5 text-ink">{t.loss}</dd>
                  </div>
                </dl>
              </article>
            );
          })}
        </div>
      </Section>

      {/* 2. Checagem externa */}
      <Section n="02" title="Checagem externa: o que foi feito, o que encontramos e o que significa" lead={EXTERNAL_SCOPE}>
        <div className={`rounded-2xl border p-5 sm:p-6 ${TONE[verdict.tone]}`}>
          <div className="flex flex-wrap items-center gap-5">
            <div className="grid h-24 w-24 shrink-0 place-items-center rounded-full bg-white shadow-inner ring-8 ring-white/60">
              <p className="font-display text-3xl font-extrabold leading-none text-n1">
                {scan10 ?? "—"}
                {scan10 && <span className="block text-center text-[10px] font-semibold text-muted">de 10</span>}
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-extrabold">{verdict.headline}</p>
              <p className="mt-1 text-sm leading-relaxed">{verdict.body}</p>
              {p.scan && <p className="mt-2 text-xs opacity-80">Checagem feita em {formatDateTime(p.scan.collectedAt)} no domínio {p.scan.domain || company}.</p>}
            </div>
          </div>
        </div>

        <ol className="mt-5 space-y-4">
          {findings.map((f, i) => {
            const c = CHECK[f.status];
            return (
              <li key={f.id} className={`overflow-hidden rounded-2xl border border-line bg-white shadow-sm ${RISE}`} style={rise(i)}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-slate-50/70 px-5 py-3">
                  <h3 className="flex items-center gap-3 font-display text-base font-extrabold text-n1">
                    <span aria-hidden className={`h-3 w-3 rounded-full ${c.dot}`} />
                    {f.name}
                  </h3>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${c.chip}`}>{c.label}</span>
                </div>
                <div className="grid gap-5 p-5 text-sm md:grid-cols-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-strong">O que fizemos</p>
                    <p className="mt-1 text-ink">{f.did}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-strong">O que encontramos</p>
                    <p className="mt-1 font-semibold text-n1">{f.found}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-strong">O que significa</p>
                    <p className="mt-1 text-ink">{f.means}</p>
                  </div>
                </div>
                {(f.status === "falha" || f.status === "parcial") && (
                  <p className="border-t border-line bg-ice/50 px-5 py-3 text-sm text-n1">
                    <b>Para resolver:</b> {f.action}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </Section>

      {/* 3. Controles */}
      <Section n="03" title="Onde estão os pontos a ajustar, por área" lead="Os 12 controles mínimos da Base 12, agrupados por área. As áreas com mais pontos a ajustar vêm primeiro.">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-line bg-white p-5 shadow-sm lg:col-span-2">
            <ul className="space-y-4">
              {areas.map((a, i) => (
                <li key={a.area}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-n1">{a.area}</span>
                    <span className={a.adjust === 0 ? "font-semibold text-green-700" : "font-semibold text-amber-700"}>
                      {a.adjust === 0 ? "Em ordem" : `${a.adjust} de ${a.total} a ajustar`}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full motion-safe:animate-[grow_1s_ease-out_both]"
                      style={{
                        width: `${a.adjust === 0 ? 4 : Math.round((100 * a.adjust) / a.total)}%`,
                        backgroundColor: a.adjust === 0 ? "#1E8449" : a.adjust === a.total ? "#C0392B" : "#D68910",
                        animationDelay: `${i * 80}ms`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-line bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-n1">Situação dos controles (os que pedem ajuste primeiro)</p>
            <ul className="mt-4 space-y-3 text-sm">
              {(Object.keys(STATUS_TEXT) as (keyof typeof STATUS_TEXT)[]).map((s) => (
                <li key={s} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-ink">
                    <span aria-hidden className="h-3 w-3 rounded-full" style={{ backgroundColor: STATUS_BAR[s] }} />
                    {STATUS_TEXT[s]}
                  </span>
                  <span className="font-display text-xl font-extrabold text-n1">{counts[s]}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* 4. O que isso abre */}
      <Section n="04" title="O que melhorar abre para a empresa">
        <ul className="grid gap-4 md:grid-cols-2">
          {opportunities().map((o, i) => (
            <li key={o} className={`flex gap-4 rounded-2xl border border-line bg-white p-5 shadow-sm ${RISE}`} style={rise(i)}>
              <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ice font-bold text-teal-strong">
                ✓
              </span>
              <p className="text-sm text-ink">{o}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* Próximo passo */}
      <section className="relative mt-10 overflow-hidden rounded-3xl bg-n1 p-6 text-white sm:p-10">
        <div aria-hidden className="pointer-events-none absolute -left-16 -top-16 h-56 w-56 rounded-full bg-teal/30 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-extrabold">Próximo passo</h2>
            <p className="mt-2 text-ice">
              {p.guided
                ? "Veja as lacunas uma a uma, com o passo a passo, e guarde as provas de cada controle."
                : "Escolha como seguir: auditoria com um profissional ou plataforma guiada, com lacunas, passo a passo, evidências e dossiê para a seguradora."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={p.guided ? "/painel/riscos" : "/painel/planos"} className="btn-primary px-6 hover:bg-sky hover:text-n1">
              {p.guided ? "Ver lacunas e como resolver" : "Escolher como seguir"}
            </Link>
            <Link href="/painel" className="btn-secondary border-white/50 text-white hover:bg-white/10">
              Ir para o painel
            </Link>
          </div>
        </div>
        <div className="relative mt-6 border-t border-white/15 pt-5">
          <DownloadButton compact />
        </div>
      </section>

      <p className="mt-8 text-center text-xs text-muted">
        Retrato do ambiente na data da coleta. Não substitui análise jurídica nem garante aceitação ou indenização por seguradora. As declarações feitas à
        seguradora são de responsabilidade da empresa.
      </p>
    </div>
      </div>
    </div>
  );
}
