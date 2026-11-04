"use client";

import { useEffect, useState, useTransition } from "react";
import {
  buildSosDescription,
  SOS_AFFECTED,
  SOS_BESTTIME,
  SOS_DONE,
  SOS_INTRO,
  SOS_NEED,
  SOS_READ_SECONDS,
  SOS_TYPES,
  SOS_WHEN,
  sosSchema,
} from "@/lib/sos";
import { openIncidentGuided } from "./actions";

type Option = { value: string; label: string };
type Draft = { type: string; when: string; affected: string[]; done: string[]; need: string[]; name: string; phone: string; besttime: string; details: string };
const EMPTY: Draft = { type: "", when: "", affected: [], done: [], need: [], name: "", phone: "", besttime: "qualquer", details: "" };
const STEPS = ["O que aconteceu", "O que foi afetado", "O que você precisa", "Contato"] as const;
const OPT = "flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2.5 text-sm font-semibold transition";
const on = (v: boolean) => (v ? "border-teal-strong bg-ice text-n1" : "border-line bg-white text-ink hover:bg-ice/60");

function Choice({ name, options, value, onChange }: { name: string; options: readonly Option[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid gap-2">
      {options.map((o) => (
        <label key={o.value} className={`${OPT} ${on(value === o.value)}`}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="h-4 w-4 accent-teal-strong" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

function Multi({ options, value, onChange }: { options: readonly Option[]; value: string[]; onChange: (v: string[]) => void }) {
  const toggle = (v: string) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {options.map((o) => (
        <label key={o.value} className={`${OPT} ${on(value.includes(o.value))}`}>
          <input type="checkbox" checked={value.includes(o.value)} onChange={() => toggle(o.value)} className="h-4 w-4 accent-teal-strong" />
          {o.label}
        </label>
      ))}
    </div>
  );
}

export function SosFlow({ orgId, disabled, whatsapp }: { orgId: string; disabled: boolean; whatsapp?: string }) {
  const [phase, setPhase] = useState<"closed" | "intro" | "form" | "done">("closed");
  const [left, setLeft] = useState(SOS_READ_SECONDS);
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [chamado, setChamado] = useState("");
  const [pending, start] = useTransition();
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  // The popup makes the person read what SOS is before it can be confirmed.
  useEffect(() => {
    if (phase !== "intro") return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    if (phase === "closed" || phase === "done" || pending) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPhase("closed");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, pending]);

  const canNext = [!!d.type && !!d.when, true, d.need.length > 0, d.name.trim().length >= 2 && d.phone.replace(/\D/g, "").length >= 10][step];

  function open() {
    setD(EMPTY);
    setStep(0);
    setError(null);
    setLeft(SOS_READ_SECONDS);
    setPhase("intro");
  }

  function submit() {
    setError(null);
    const parsed = sosSchema.safeParse(d);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    start(async () => {
      const r = await openIncidentGuided(orgId, d);
      if (r.ok) {
        setChamado(r.chamado);
        setPhase("done");
      } else setError(r.error);
    });
  }

  const parsed = sosSchema.safeParse(d);
  const waText =
    whatsapp && chamado && parsed.success ? `SOS Sentinela, chamado ${chamado}. ${buildSosDescription(parsed.data).replace(/\n/g, " | ")}` : "";

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={open}
        className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3 text-base font-bold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        🚨 Abrir chamado SOS
      </button>

      {phase !== "closed" && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-n1/70 p-4" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="sos-title" className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            {phase === "intro" && (
              <>
                <p className="text-xs font-bold uppercase tracking-widest text-red-700">Antes de continuar</p>
                <h2 id="sos-title" className="mt-1 font-display text-2xl font-extrabold text-n1">
                  SOS é para incidente cibernético
                </h2>
                <ul className="mt-4 space-y-3 text-sm text-ink">
                  {SOS_INTRO.map((t, i) => (
                    <li key={t} className="flex gap-3">
                      <span
                        aria-hidden
                        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${i === 0 ? "bg-red-100 text-red-700" : "bg-ice text-teal-strong"}`}
                      >
                        {i === 0 ? "!" : i}
                      </span>
                      {t}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <button type="button" onClick={() => setPhase("closed")} className="text-sm font-semibold text-muted hover:text-n1">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={left > 0}
                    onClick={() => {
                      setStep(0);
                      setPhase("form");
                    }}
                    className="btn-primary min-w-56 bg-red-600 hover:bg-red-500"
                  >
                    {left > 0 ? `Leia com atenção… ${left}s` : "Entendi, abrir o chamado"}
                  </button>
                </div>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div className="h-full rounded-full bg-red-500 transition-all duration-1000 ease-linear" style={{ width: `${((SOS_READ_SECONDS - left) / SOS_READ_SECONDS) * 100}%` }} />
                </div>
              </>
            )}

            {phase === "form" && (
              <>
                <p className="text-xs font-semibold uppercase tracking-wide text-teal-strong">
                  Passo {step + 1} de {STEPS.length}
                </p>
                <h2 id="sos-title" className="mt-1 font-display text-2xl font-extrabold text-n1">
                  {STEPS[step]}
                </h2>
                <div className="mt-2 flex gap-1.5" aria-hidden>
                  {STEPS.map((s, i) => (
                    <span key={s} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-red-500" : "bg-line"}`} />
                  ))}
                </div>

                <div className="mt-5 space-y-5">
                  {step === 0 && (
                    <>
                      <div>
                        <p className="mb-2 text-sm font-semibold text-n1">O que aconteceu?</p>
                        <Choice name="type" options={SOS_TYPES} value={d.type} onChange={(v) => set("type", v)} />
                      </div>
                      <div>
                        <p className="mb-2 text-sm font-semibold text-n1">Quando foi?</p>
                        <Choice name="when" options={SOS_WHEN} value={d.when} onChange={(v) => set("when", v)} />
                      </div>
                    </>
                  )}
                  {step === 1 && (
                    <>
                      <div>
                        <p className="mb-2 text-sm font-semibold text-n1">
                          O que foi afetado? <span className="font-normal text-muted">(marque o que souber)</span>
                        </p>
                        <Multi options={SOS_AFFECTED} value={d.affected} onChange={(v) => set("affected", v)} />
                      </div>
                      <div>
                        <p className="mb-2 text-sm font-semibold text-n1">O que você já fez?</p>
                        <Multi options={SOS_DONE} value={d.done} onChange={(v) => set("done", v)} />
                      </div>
                    </>
                  )}
                  {step === 2 && (
                    <div>
                      <p className="mb-2 text-sm font-semibold text-n1">O que você precisa da equipe?</p>
                      <Multi options={SOS_NEED} value={d.need} onChange={(v) => set("need", v)} />
                    </div>
                  )}
                  {step === 3 && (
                    <>
                      <div>
                        <label htmlFor="sos-name" className="block text-sm font-semibold text-n1">
                          Seu nome
                        </label>
                        <input id="sos-name" value={d.name} onChange={(e) => set("name", e.target.value)} maxLength={80} autoComplete="name" className="field" />
                      </div>
                      <div>
                        <label htmlFor="sos-phone" className="block text-sm font-semibold text-n1">
                          Telefone com DDD (de preferência com WhatsApp)
                        </label>
                        <input id="sos-phone" value={d.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" autoComplete="tel" placeholder="(11) 99999-0000" className="field" />
                      </div>
                      <div>
                        <p className="mb-2 text-sm font-semibold text-n1">Melhor horário para falarmos</p>
                        <Choice name="besttime" options={SOS_BESTTIME} value={d.besttime} onChange={(v) => set("besttime", v)} />
                      </div>
                      <div>
                        <label htmlFor="sos-details" className="block text-sm font-semibold text-n1">
                          Quer contar mais alguma coisa? <span className="font-normal text-muted">(opcional)</span>
                        </label>
                        <textarea id="sos-details" value={d.details} onChange={(e) => set("details", e.target.value)} maxLength={600} rows={3} className="field" placeholder="Não escreva senhas." />
                      </div>
                    </>
                  )}
                </div>

                {error && (
                  <p role="alert" className="mt-4 text-sm text-red-700">
                    {error}
                  </p>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => (step === 0 ? setPhase("closed") : setStep(step - 1))}
                    className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-n3 hover:bg-ice"
                  >
                    {step === 0 ? "Cancelar" : "Voltar"}
                  </button>
                  {step < STEPS.length - 1 ? (
                    <button type="button" disabled={!canNext} onClick={() => setStep(step + 1)} className="btn-primary px-6">
                      Próximo
                    </button>
                  ) : (
                    <button type="button" disabled={!canNext || pending} onClick={submit} className="btn-primary bg-red-600 px-6 hover:bg-red-500">
                      {pending ? "Acionando a equipe…" : "Acionar a equipe"}
                    </button>
                  )}
                </div>
              </>
            )}

            {phase === "done" && (
              <div className="text-center">
                <div aria-hidden className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-green-100 text-3xl">
                  ✅
                </div>
                <h2 id="sos-title" className="mt-4 font-display text-2xl font-extrabold text-n1">
                  Equipe acionada
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Chamado <b className="text-n1">{chamado}</b>
                </p>
                <p className="mt-3 text-sm text-ink">
                  A equipe especializada da DataDops recebeu o seu relato completo e vai entrar em contato pelo telefone que você informou. Mantenha o celular por perto.
                </p>
                <ul className="mx-auto mt-4 max-w-sm space-y-1 text-left text-sm text-ink">
                  <li>• Se um computador mostra tela de resgate, desconecte-o da rede, mas não o desligue.</li>
                  <li>• Não pague nem responda aos golpistas.</li>
                </ul>
                {waText && (
                  <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-5 w-full">
                    Também enviar pelo meu WhatsApp
                  </a>
                )}
                <button type="button" onClick={() => setPhase("closed")} className="btn-primary mt-3 w-full">
                  Fechar
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
