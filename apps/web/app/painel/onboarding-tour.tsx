"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TOUR_STEPS, tourStorageKey } from "@/lib/tour";

const OPEN_EVENT = "sentinela:open-tour";

function remember(key: string) {
  try {
    localStorage.setItem(key, "done");
  } catch {
    /* private window or blocked storage: the tour may show again, nothing breaks */
  }
}

// First-access tour. Skipping or finishing is remembered per company in this browser only.
export function OnboardingTour({ orgId }: { orgId: string }) {
  const key = tourStorageKey(orgId);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const primary = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(key) === "done";
    } catch {
      seen = false;
    }
    if (!seen) setOpen(true);
    const reopen = () => {
      setStep(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, [key]);

  const close = useCallback(() => {
    remember(key);
    setOpen(false);
  }, [key]);

  useEffect(() => {
    if (!open) return;
    primary.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step, close]);

  if (!open) return null;
  const last = step === TOUR_STEPS.length - 1;
  const s = TOUR_STEPS[step];

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-n1/60 p-4" role="presentation">
      <div role="dialog" aria-modal="true" aria-labelledby="tour-title" className="w-full max-w-md rounded-3xl bg-white p-7 shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-wide text-teal-strong">
          Tutorial · {step + 1} de {TOUR_STEPS.length}
        </p>
        <h2 id="tour-title" className="mt-2 text-xl font-bold text-n1">
          {s.title}
        </h2>
        <p className="mt-2 text-ink">{s.text}</p>

        <div className="mt-5 flex gap-1.5" aria-hidden>
          {TOUR_STEPS.map((_, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-teal-strong" : "bg-line"}`} />
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={close} className="text-sm font-semibold text-muted hover:text-n1">
            Continuar sem o tutorial
          </button>
          <div className="flex gap-2">
            {step > 0 && (
              <button type="button" onClick={() => setStep(step - 1)} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-n3 hover:bg-ice">
                Voltar
              </button>
            )}
            <button ref={primary} type="button" onClick={() => (last ? close() : setStep(step + 1))} className="btn-primary px-5">
              {last ? "Começar" : "Próximo"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TourButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} className={className}>
      Ver tutorial
    </button>
  );
}
