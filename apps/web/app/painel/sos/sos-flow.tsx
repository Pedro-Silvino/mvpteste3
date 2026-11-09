"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  buildSosDescription,
  SOS_AFFECTED,
  SOS_DONE,
  SOS_INTRO,
  SOS_READ_SECONDS,
  SOS_SERVICES,
  SOS_TYPES,
  SOS_WHEN,
  sosSchema,
} from "@/lib/sos";
import { useFocusTrap } from "@/app/_components/use-focus-trap";
import { openIncidentGuided } from "./actions";
import { SosIcon } from "./sos-icons";

type Screen = "start" | "type" | "contact" | "done";
type Draft = { service: string; type: string; when: string; affected: string[]; done: string[]; name: string; phone: string; details: string };
const EMPTY: Draft = { service: "", type: "", when: "", affected: [], done: [], name: "", phone: "", details: "" };
const CONTACT_KEY = "sentinela:sos-contact:v1";
const SLIDE = "motion-safe:animate-[tour-pop_0.25s_ease-out]";

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-10 rounded-full border px-4 py-1.5 text-sm font-semibold transition ${active ? "border-red-500 bg-red-50 text-red-800" : "border-line bg-white text-ink hover:bg-slate-50"}`}
    >
      {children}
    </button>
  );
}

export function SosFlow({ orgId, disabled, whatsapp }: { orgId: string; disabled: boolean; whatsapp?: string }) {
  const [open, setOpen] = useState(false);
  const [screen, setScreen] = useState<Screen>("start");
  const [left, setLeft] = useState(SOS_READ_SECONDS);
  const [d, setD] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [chamado, setChamado] = useState("");
  const [pending, start] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(open, dialogRef);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const toggle = (k: "affected" | "done", v: string) => setD((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((i) => i !== v) : [...x[k], v] }));
  const isIncident = d.service === "incident";
  // Empty option strings mean "not chosen": the schema only accepts a real value or nothing.
  const body = { ...d, type: d.type || undefined, when: d.when || undefined };
  const ready = left === 0;

  useEffect(() => {
    if (!open || screen !== "start") return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [open, screen]);

  useEffect(() => {
    if (!open || pending || screen === "done") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pending, screen]);

  // Contact saved on this browser makes the next call faster (no typing while under stress).
  useEffect(() => {
    if (screen !== "contact") return;
    try {
      const saved = JSON.parse(localStorage.getItem(CONTACT_KEY) ?? "null") as { name?: string; phone?: string } | null;
      if (saved) setD((x) => ({ ...x, name: x.name || saved.name || "", phone: x.phone || saved.phone || "" }));
    } catch {
      /* no storage: the person types it */
    }
    nameRef.current?.focus();
  }, [screen]);

  function begin() {
    setD(EMPTY);
    setError(null);
    setLeft(SOS_READ_SECONDS);
    setScreen("start");
    setOpen(true);
  }

  function pickService(value: string) {
    if (!ready) return;
    setD((x) => ({ ...x, service: value }));
    setScreen(value === "incident" ? "type" : "contact");
  }

  // Type and moment are one-tap each; the screen moves on by itself when both are chosen.
  function pick(k: "type" | "when", value: string) {
    const next = { ...d, [k]: value };
    setD(next);
    if (next.type && next.when) setTimeout(() => setScreen("contact"), 180);
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    setError(null);
    const parsed = sosSchema.safeParse(body);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    try {
      localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: d.name.trim(), phone: d.phone }));
    } catch {
      /* ignore */
    }
    start(async () => {
      const r = await openIncidentGuided(orgId, body);
      if (r.ok) {
        setChamado(r.chamado);
        setScreen("done");
      } else setError(r.error);
    });
  }

  const parsed = sosSchema.safeParse(body);
  const waText = whatsapp && chamado && parsed.success ? `Sentinela, chamado ${chamado}. ${buildSosDescription(parsed.data).replace(/\n/g, " | ")}` : "";
  const service = SOS_SERVICES.find((s) => s.value === d.service);
  const back = () => setScreen(screen === "contact" && isIncident ? "type" : "start");
  const progress = { start: 1, type: 2, contact: isIncident ? 3 : 2, done: 3 }[screen];
  const total = isIncident ? 3 : d.service ? 2 : 3;

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={begin}
        className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3 text-base font-bold text-white shadow-lg shadow-red-600/25 transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <SosIcon name="incident" className="h-5 w-5 transition group-hover:scale-110" />
        Falar com a equipe especializada
      </button>

      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-n1/75 p-3 backdrop-blur-sm sm:p-4" role="presentation">
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="sos-title" className="w-full max-w-xl overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="relative bg-gradient-to-br from-red-700 via-red-600 to-n3 px-6 py-5 text-white">
              <div aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10 blur-xl" />
              <div className="relative flex items-center gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/30">
                  <SosIcon name={screen === "done" ? "check" : service ? service.value : "incident"} className="h-7 w-7" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-100">
                    {screen === "done" ? "Tudo certo" : `SOS · passo ${progress} de ${total}`}
                  </p>
                  <h2 id="sos-title" className="font-display text-xl font-extrabold leading-tight sm:text-2xl">
                    {screen === "start" && "O que você precisa?"}
                    {screen === "type" && "O que aconteceu?"}
                    {screen === "contact" && (isIncident ? "Como falamos com você?" : `${service?.label}: como falamos com você?`)}
                    {screen === "done" && "Equipe acionada"}
                  </h2>
                </div>
                {screen === "start" && (
                  <div role="status" className="relative grid h-14 w-14 shrink-0 place-items-center">
                    <span className="sr-only">{ready ? "Pronto para escolher." : "Leia com calma antes de escolher."}</span>
                    <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
                      <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,.25)" strokeWidth="3" />
                      <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        stroke="#fff"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={94.2}
                        strokeDashoffset={94.2 * (left / SOS_READ_SECONDS)}
                        style={{ transition: "stroke-dashoffset 1s linear" }}
                      />
                    </svg>
                    <span aria-hidden className="relative font-display text-lg font-extrabold">{ready ? "✓" : left}</span>
                  </div>
                )}
              </div>
              <div className="relative mt-4 flex gap-1.5" aria-hidden>
                {Array.from({ length: total }).map((_, i) => (
                  <span key={i} className={`h-1 flex-1 rounded-full transition-colors ${i < progress ? "bg-white" : "bg-white/25"}`} />
                ))}
              </div>
            </div>

            <div className="p-5 sm:p-6">
              {screen === "start" && (
                <div className={SLIDE}>
                  <ul className="space-y-1.5 rounded-xl bg-red-50 p-4 text-sm text-red-950">
                    {SOS_INTRO.map((t, i) => (
                      <li key={t} className="flex gap-2">
                        <span aria-hidden className="font-bold text-red-600">
                          {i === 0 ? "!" : "•"}
                        </span>
                        {i === 0 ? <b>{t}</b> : t}
                      </li>
                    ))}
                  </ul>
                  <div className={`mt-4 grid gap-3 sm:grid-cols-2 ${ready ? "" : "pointer-events-none opacity-50"}`} aria-disabled={!ready}>
                    {SOS_SERVICES.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        disabled={!ready}
                        onClick={() => pickService(s.value)}
                        className={`group flex gap-3 rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${s.value === "incident" ? "border-red-300 bg-red-50/60 hover:border-red-500" : "border-line bg-white hover:border-teal-strong"}`}
                      >
                        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${s.value === "incident" ? "bg-red-600 text-white" : "bg-ice text-teal-strong"}`}>
                          <SosIcon name={s.value} />
                        </span>
                        <span>
                          <span className="block font-display text-base font-extrabold text-n1">{s.label}</span>
                          <span className="mt-0.5 block text-xs text-muted">{s.hint}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-center text-xs text-muted">{ready ? "Toque em uma opção para continuar." : `Leia os avisos acima. As opções liberam em ${left}s.`}</p>
                </div>
              )}

              {screen === "type" && (
                <div className={SLIDE}>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {SOS_TYPES.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        aria-pressed={d.type === t.value}
                        onClick={() => pick("type", t.value)}
                        className={`flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-xs font-semibold leading-snug transition hover:-translate-y-0.5 ${d.type === t.value ? "border-red-500 bg-red-50 text-red-900 shadow-md" : "border-line bg-white text-ink hover:border-red-300"}`}
                      >
                        <span className={`grid h-11 w-11 place-items-center rounded-xl ${d.type === t.value ? "bg-red-600 text-white" : "bg-slate-100 text-n3"}`}>
                          <SosIcon name={t.value} />
                        </span>
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <p className="mb-2 mt-5 text-sm font-semibold text-n1">Quando foi?</p>
                  <div className="flex flex-wrap gap-2">
                    {SOS_WHEN.map((w) => (
                      <Chip key={w.value} active={d.when === w.value} onClick={() => pick("when", w.value)}>
                        {w.label}
                      </Chip>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted">Ao marcar o tipo e o momento, a próxima tela abre sozinha.</p>
                </div>
              )}

              {screen === "contact" && (
                <form onSubmit={submit} className={`space-y-4 ${SLIDE}`}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="sos-name" className="block text-sm font-semibold text-n1">
                        Seu nome
                      </label>
                      <input ref={nameRef} id="sos-name" value={d.name} onChange={(e) => set("name", e.target.value)} maxLength={80} autoComplete="name" className="field" />
                    </div>
                    <div>
                      <label htmlFor="sos-phone" className="block text-sm font-semibold text-n1">
                        Telefone com DDD
                      </label>
                      <input id="sos-phone" value={d.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" autoComplete="tel" placeholder="(11) 99999-0000" className="field" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="sos-details" className="block text-sm font-semibold text-n1">
                      {isIncident ? "Quer contar mais?" : "Conte o que você quer"} <span className="font-normal text-muted">(opcional)</span>
                    </label>
                    <textarea
                      id="sos-details"
                      value={d.details}
                      onChange={(e) => set("details", e.target.value)}
                      maxLength={600}
                      rows={2}
                      className="field"
                      placeholder={isIncident ? "Não escreva senhas." : "Ex.: equipe de 30 pessoas, foco em golpes por e-mail."}
                    />
                  </div>
                  {isIncident && (
                    <details className="rounded-xl border border-line bg-slate-50/60 p-3">
                      <summary className="cursor-pointer text-sm font-semibold text-n1">Ajuda a equipe agir mais rápido (opcional)</summary>
                      <p className="mb-2 mt-3 text-xs font-semibold uppercase tracking-wide text-muted">O que foi afetado</p>
                      <div className="flex flex-wrap gap-2">
                        {SOS_AFFECTED.map((a) => (
                          <Chip key={a.value} active={d.affected.includes(a.value)} onClick={() => toggle("affected", a.value)}>
                            {a.label}
                          </Chip>
                        ))}
                      </div>
                      <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-muted">O que você já fez</p>
                      <div className="flex flex-wrap gap-2">
                        {SOS_DONE.map((a) => (
                          <Chip key={a.value} active={d.done.includes(a.value)} onClick={() => toggle("done", a.value)}>
                            {a.label}
                          </Chip>
                        ))}
                      </div>
                    </details>
                  )}
                  {error && (
                    <p role="alert" className="text-sm text-red-700">
                      {error}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button type="button" disabled={pending} onClick={back} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold text-n3 hover:bg-ice">
                      Voltar
                    </button>
                    <button type="submit" disabled={pending} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-red-600 px-6 font-bold text-white transition hover:bg-red-500 disabled:opacity-60">
                      <SosIcon name="incident" className="h-5 w-5" />
                      {pending ? "Enviando…" : isIncident ? "Acionar a equipe agora" : "Enviar solicitação"}
                    </button>
                  </div>
                </form>
              )}

              {screen === "done" && (
                <div className={`text-center ${SLIDE}`}>
                  <div aria-hidden className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-green-100 text-green-600 ring-8 ring-green-50">
                    <SosIcon name="check" className="h-10 w-10" />
                  </div>
                  <p className="mt-3 text-sm text-muted">
                    Chamado <b className="text-n1">{chamado}</b>
                  </p>
                  <p className="mt-2 text-sm text-ink">
                    A equipe especializada da DataDops recebeu o seu pedido e vai entrar em contato pelo telefone informado. Mantenha o celular por perto.
                  </p>
                  {isIncident && (
                    <ul className="mx-auto mt-4 max-w-sm space-y-1.5 rounded-xl bg-amber-50 p-4 text-left text-sm text-amber-950">
                      <li>• Se um computador mostra tela de resgate, desconecte-o da rede, mas não o desligue.</li>
                      <li>• Não pague nem responda aos golpistas.</li>
                    </ul>
                  )}
                  {waText && (
                    <a href={`https://wa.me/${whatsapp}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noopener noreferrer" className="btn-secondary mt-5 w-full">
                      Também enviar pelo meu WhatsApp
                    </a>
                  )}
                  <button type="button" onClick={() => setOpen(false)} className="btn-primary mt-3 w-full">
                    Fechar
                  </button>
                </div>
              )}

              {screen !== "done" && screen !== "contact" && (
                <div className="mt-4 flex items-center justify-between">
                  <button type="button" onClick={() => (screen === "type" ? setScreen("start") : setOpen(false))} className="text-sm font-semibold text-muted hover:text-n1">
                    {screen === "type" ? "Voltar" : "Cancelar"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
