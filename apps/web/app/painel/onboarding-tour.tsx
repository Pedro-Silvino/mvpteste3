"use client";

import { useFocusTrap } from "@/app/_components/use-focus-trap";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { TourStep } from "@/lib/tour";

const OPEN_EVENT = "sentinela:open-tour";
export const REVEAL_EVENT = "sentinela:reveal-nav";
const PAD = 6;
const CARD_W = 384;

type Box = { top: number; left: number; width: number; height: number };

function remember(key: string) {
  try {
    localStorage.setItem(key, "done");
  } catch {
    /* private window or blocked storage: the tour may show again, nothing breaks */
  }
}

// The menu exists twice (side on desktop, top on mobile); only one of them is visible.
function findTarget(route: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${route}"]`);
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

// Places the card next to the highlighted spot and always inside the screen, using the card's real height.
function cardPosition(box: Box | null, h: number): React.CSSProperties {
  if (!box) return { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(CARD_W, vw - 32);
  const height = h || 360;
  const top = (t: number) => Math.max(16, Math.min(t, vh - height - 16));
  if (vw >= 1024 && box.left + box.width + 24 + w < vw) {
    return { top: top(box.top - 8), left: box.left + box.width + 20, width: w };
  }
  const left = Math.max(16, Math.min(box.left, vw - w - 16));
  const below = box.top + box.height + 18;
  if (below + height + 16 <= vh) return { top: below, left, width: w };
  const above = box.top - height - 18;
  if (above >= 16) return { top: above, left, width: w };
  return { top: top(below), left, width: w };
}

const CONFETTI = ["#224FE6", "#A9BCF5", "#E6EBF7", "#1736BA", "#F5B942", "#7BD389"];

// First-access tour: a spotlight on the menu item being explained. Clicking the highlighted item or "Próximo"
// moves on. Skipping or finishing is remembered per company in this browser only.
export function OnboardingTour({ storageKey, steps }: { storageKey: string; steps: readonly TourStep[] }) {
  const key = storageKey;
  const TOUR_STEPS = steps;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [party, setParty] = useState(false);
  const [clickable, setClickable] = useState(false);
  const primary = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, cardRef);
  const [cardH, setCardH] = useState(0);
  const s = TOUR_STEPS[step];
  const last = step === TOUR_STEPS.length - 1;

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
      setParty(false);
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, reopen);
    return () => window.removeEventListener(OPEN_EVENT, reopen);
  }, [key]);

  const close = useCallback(
    (celebrate = false) => {
      remember(key);
      setOpen(false);
      if (celebrate) {
        setParty(true);
        setTimeout(() => setParty(false), 3200);
      }
    },
    [key],
  );

  const next = useCallback(() => {
    if (last) close(true);
    else setStep((n) => n + 1);
  }, [last, close]);

  useLayoutEffect(() => {
    if (open && cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [open, step, box]);

  // Spotlight: find the highlighted item (opening its menu group first), keep the box in sync with scroll and resize.
  useEffect(() => {
    if (!open) return;
    let el: HTMLElement | null = null;
    const place = () => {
      const found = el ?? (s.target ? findTarget(s.target) : null);
      setClickable(found?.tagName === "A");
      if (!found) return setBox(null);
      const r = found.getBoundingClientRect();
      const top = Math.max(r.top - PAD, 4);
      setBox({ top, left: r.left - PAD, width: r.width + PAD * 2, height: Math.min(r.bottom + PAD, window.innerHeight - 4) - top });
    };

    // Clicking the highlighted item moves the tour on instead of leaving the page.
    const onTarget = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      next();
    };

    // The menu groups are collapsible: ask the menu to open the group of the target, then look for it.
    if (s.target) document.dispatchEvent(new CustomEvent(REVEAL_EVENT, { detail: s.target }));
    const arm = () => {
      el = s.target ? findTarget(s.target) : null;
      el?.scrollIntoView({ block: el.getBoundingClientRect().height > window.innerHeight * 0.6 ? "start" : "nearest", inline: "center" });
      if (el?.tagName === "A") el.addEventListener("click", onTarget, true);
      place();
    };
    const t1 = setTimeout(arm, s.target ? 140 : 0);
    const t2 = setTimeout(place, 420); // after the scroll settles
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      el?.removeEventListener("click", onTarget, true);
    };
  }, [open, step, s.target, next]);

  useEffect(() => {
    if (!open) return;
    primary.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") setStep((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step, close, next]);

  return (
    <>
      {party && (
        <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" aria-hidden>
          {Array.from({ length: 36 }).map((_, i) => (
            <span
              key={i}
              className="absolute top-0 block h-3 w-2 rounded-sm"
              style={{
                left: `${(i * 97) % 100}%`,
                background: CONFETTI[i % CONFETTI.length],
                animation: `tour-confetti ${1.6 + (i % 5) * 0.35}s ease-in ${(i % 7) * 0.08}s forwards`,
              }}
            />
          ))}
          <p className="absolute inset-x-0 top-1/3 text-center text-3xl font-bold text-n1 drop-shadow-sm">Tudo pronto! 🎉</p>
        </div>
      )}

      {open && (
        <div className="pointer-events-none fixed inset-0 z-50" role="presentation">
          {box ? (
            <div
              aria-hidden
              className="pointer-events-none fixed rounded-xl motion-safe:animate-[tour-pulse_1.8s_ease-in-out_infinite]"
              style={{ top: box.top, left: box.left, width: box.width, height: box.height, boxShadow: "0 0 0 9999px rgba(5,22,35,0.68), 0 0 0 3px #89D1E2" }}
            />
          ) : (
            <div aria-hidden className="absolute inset-0 bg-n1/65" />
          )}

          <div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tour-title"
            className="pointer-events-auto fixed max-h-[calc(100vh-2rem)] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl motion-safe:animate-[tour-pop_0.25s_ease-out]"
            style={{ width: CARD_W, ...cardPosition(box, cardH) }}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wide text-teal-strong">
                Passo {step + 1} de {TOUR_STEPS.length}
              </p>
              <span className="inline-block text-3xl motion-safe:animate-[tour-wave_1.6s_ease-in-out_infinite]" aria-hidden>
                {s.emoji}
              </span>
            </div>
            <h2 id="tour-title" className="mt-1 text-xl font-bold text-n1">
              {s.title}
            </h2>
            <p className="mt-2 text-ink">{s.text}</p>
            {box && s.action && (
              <p className="mt-3 rounded-lg bg-ice px-3 py-2 text-sm font-semibold text-n3">
                👆 {s.action}
                {clickable ? " (ou em Próximo) para continuar" : ""}
              </p>
            )}

            <div className="mt-4 flex gap-1.5" aria-hidden>
              {TOUR_STEPS.map((_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? "bg-teal-strong" : "bg-line"}`} />
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => close()} className="text-sm font-semibold text-muted hover:text-n1">
                Continuar sem o tutorial
              </button>
              <div className="flex gap-2">
                {step > 0 && (
                  <button type="button" onClick={() => setStep(step - 1)} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-n3 hover:bg-ice">
                    Voltar
                  </button>
                )}
                <button ref={primary} type="button" onClick={next} className="btn-primary px-5">
                  {last ? "Concluir 🎉" : step === 0 ? "Vamos lá" : "Próximo"}
                </button>
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-muted">Dica: use as setas ← → do teclado.</p>
          </div>
        </div>
      )}
    </>
  );
}

export function TourButton({ className }: { className?: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))} className={className}>
      Ver tutorial
    </button>
  );
}
