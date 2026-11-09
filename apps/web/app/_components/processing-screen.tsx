"use client";

import { useEffect, useRef, useState } from "react";
import { signOut } from "@/app/auth/actions";
import {
  CHECKS,
  PHASES,
  TIMELINE_MS,
  TIPS,
  checksDoneAt,
  currentPhaseAt,
  processingState,
  progressAt,
  tipIndexAt,
} from "@/lib/processing";

const TICK_MS = 100;
const READY_HOLD_MS = 1_000; // "Relatório pronto" stays on screen this long before the dashboard opens

// Waiting screen while the worker builds the report. The timeline is illustrative (the worker does not report partial
// progress): it shows the real kinds of checks, never a result. The bar holds at 95% until the report really exists.
export function ProcessingScreen({
  title = "Montando o seu relatório…",
  reportReady = false,
  onFinished,
}: {
  title?: string;
  reportReady?: boolean;
  onFinished?: () => void;
}) {
  const [elapsed, setElapsed] = useState(0);
  const finishedRef = useRef(false);
  const onFinishedRef = useRef(onFinished);

  useEffect(() => {
    onFinishedRef.current = onFinished;
  }, [onFinished]);

  useEffect(() => {
    const started = Date.now();
    const clock = setInterval(() => setElapsed(Date.now() - started), TICK_MS);
    return () => clearInterval(clock);
  }, []);

  const animationOver = elapsed >= TIMELINE_MS;
  const allDone = animationOver && reportReady;

  useEffect(() => {
    if (!allDone || finishedRef.current) return;
    finishedRef.current = true;
    const t = setTimeout(() => onFinishedRef.current?.(), READY_HOLD_MS);
    return () => clearTimeout(t);
  }, [allDone]);

  const done = checksDoneAt(elapsed);
  const phaseId = currentPhaseAt(elapsed);
  const phaseIndex = PHASES.findIndex((p) => p.id === phaseId);
  const phase = PHASES[phaseIndex];
  const progress = progressAt(elapsed, reportReady);
  const state = processingState(elapsed);
  const phaseChecks = CHECKS.map((c, i) => ({ ...c, i })).filter((c) => c.phase === phaseId);

  return (
    <div className="w-full max-w-xl rounded-3xl bg-white p-6 shadow-lg shadow-n3/10 sm:p-9">
      <div className="relative mx-auto grid h-20 w-20 place-items-center" aria-hidden>
        <span className={`absolute inset-0 rounded-full bg-sky/40 ${allDone ? "" : "motion-safe:animate-ping"}`} />
        <span className={`absolute inset-2 rounded-full border-4 border-ice ${allDone ? "border-teal" : "border-t-teal motion-safe:animate-spin"}`} />
        <svg viewBox="0 0 24 24" className="relative h-8 w-8 text-n3" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" strokeLinejoin="round" />
          <path d="M9 12l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>

      <h1 className="mt-5 text-center text-2xl font-bold text-n1">{allDone ? "Relatório pronto" : title}</h1>

      <div aria-live="polite" className="mt-1 text-center">
        <p className="text-sm font-semibold text-teal-strong">{phase.title}</p>
        <p className="text-sm text-muted">{phase.subtitle}</p>
      </div>

      <div
        role="progressbar"
        aria-label="Progresso da geração do relatório"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        className="mt-5 h-2.5 w-full overflow-hidden rounded-full bg-ice"
      >
        <div className="h-full rounded-full bg-teal-strong transition-[width] duration-300 ease-out" style={{ width: `${progress}%` }} />
      </div>
      <p className="mt-1.5 text-center text-xs text-muted">
        Verificações: {Math.min(done, CHECKS.length)} de {CHECKS.length}
      </p>

      <ol className="mt-5 flex flex-wrap items-center justify-center gap-2" aria-label="Etapas">
        {PHASES.map((p, i) => (
          <li
            key={p.id}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-500 ${
              i < phaseIndex || allDone ? "bg-teal-strong text-white" : i === phaseIndex ? "bg-ice text-teal-strong ring-2 ring-teal/40" : "bg-line text-muted"
            }`}
          >
            {i < phaseIndex || allDone ? "✓ " : ""}
            {p.title}
          </li>
        ))}
      </ol>

      <ul className="mt-5 space-y-3">
        {phaseChecks.map((c) => {
          const s = c.i < done ? "done" : c.i === Math.min(done, CHECKS.length - 1) && !animationOver ? "active" : animationOver && c.i === CHECKS.length - 1 && !reportReady ? "active" : c.i < done ? "done" : "todo";
          return (
            <li key={c.label} className={`flex items-start gap-3 text-sm transition-opacity duration-500 ${s === "todo" ? "opacity-40" : "opacity-100"}`}>
              <span
                aria-hidden
                className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors duration-500 ${
                  s === "done" ? "bg-teal-strong text-white" : s === "active" ? "bg-ice text-teal-strong motion-safe:animate-pulse" : "bg-line text-muted"
                }`}
              >
                {s === "done" ? "✓" : "•"}
              </span>
              <span>
                <span className={s === "active" ? "font-semibold text-n1" : "text-ink"}>{c.label}</span>
                {s !== "todo" && <span className="mt-0.5 block text-xs text-muted">{c.why}</span>}
              </span>
            </li>
          );
        })}
      </ul>

      {animationOver && !reportReady && <p className="mt-4 text-center text-sm text-muted">Finalizando os últimos detalhes…</p>}

      <p key={tipIndexAt(elapsed)} className="mt-6 rounded-xl bg-ice/60 px-4 py-3 text-center text-sm text-n3 motion-safe:animate-[rise_0.5s_ease-out]">
        {TIPS[tipIndexAt(elapsed)]}
      </p>

      {state !== "normal" && (
        <div role="status" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="font-semibold">{state === "slow" ? "Está demorando mais que o normal." : "Ainda não conseguimos terminar o seu relatório."}</p>
          <p className="mt-1">
            {state === "slow"
              ? "As suas respostas estão salvas. Você pode atualizar a página ou voltar daqui a pouco."
              : "As suas respostas estão salvas. Fale com a equipe DataDops e informe o domínio da empresa; ou tente de novo mais tarde."}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => window.location.reload()} className="rounded-lg border border-amber-300 bg-white px-4 py-2 font-semibold text-amber-900 hover:bg-amber-100">
              Atualizar a página
            </button>
            <form action={signOut}>
              <button className="font-semibold underline">Sair desta conta</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
