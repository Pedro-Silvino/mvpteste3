import Link from "next/link";
import { splitThreats } from "@/lib/threat-lock";
import { opportunities, type Level, type Threat } from "@/lib/threats";

const LEVEL_CHIP: Record<Level, string> = {
  Alto: "tone-bad",
  Médio: "tone-warn",
  Baixo: "tone-ok",
  "Sem dado": "tone-neutral",
};
const LEVEL_BAR: Record<Level, string> = {
  Alto: "border-l-red-500",
  Médio: "border-l-amber-500",
  Baixo: "border-l-green-600",
  "Sem dado": "border-l-slate-300",
};
const card = "rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6";

// Cartão de um ataque bloqueado: não leva nome nem texto do ataque (o servidor nem envia), só a ideia de que há mais.
export function LockedThreatCards({ count, href = "/painel/planos" }: { count: number; href?: string }) {
  if (count <= 0) return null;
  return (
    <div className="relative mt-3 overflow-hidden rounded-xl border border-dashed border-line bg-surface p-4">
      <div aria-hidden className="space-y-2 opacity-60">
        {Array.from({ length: Math.min(count, 3) }, (_, i) => (
          <div key={i} className="flex items-center justify-between gap-3 rounded-lg bg-white p-3">
            <div className="skeleton h-3 w-1/2 !animate-none" />
            <div className="skeleton h-5 w-24 !animate-none" />
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-n1">
          <b>+{count} {count === 1 ? "tipo de ataque bloqueado" : "tipos de ataque bloqueados"}.</b> Veja todos, com o prejuízo possível, depois de assinar um plano.
        </p>
        <Link href={href} className="btn-primary">
          Ver planos
        </Link>
      </div>
    </div>
  );
}

// Shows WHICH KIND of attack the company is exposed to, what it could cost, and what it gains by fixing.
// It never names a control or a fix: that is the paid part. Sem plano pago, só os primeiros aparecem; o resto fica bloqueado.
export function ThreatSection({ threats, unlocked = true }: { threats: Threat[]; unlocked?: boolean }) {
  const { visible, lockedCount } = splitThreats(threats, unlocked);
  return (
    <>
      <section className={card}>
        <h2 className="text-lg font-bold text-n1">Tipos de ataque e prejuízo possível</h2>
        <p className="mt-1 text-sm text-muted">O que as suas respostas e a checagem pública apontam, do mais ao menos exposto.</p>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {visible.map((t) => (
            <article key={t.id} className={`rounded-xl border border-line border-l-4 p-4 ${LEVEL_BAR[t.level]}`}>
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-bold leading-snug text-n1">{t.name}</h3>
                <span className={`shrink-0 rounded-full px-3 py-0.5 text-xs font-semibold ${LEVEL_CHIP[t.level]}`}>
                  {t.level === "Sem dado" ? "Sem dado" : `Exposição ${t.level.toLowerCase()}`}
                </span>
              </div>
              <p className="mt-2 text-sm text-ink">
                <span className="font-semibold text-n3">Como acontece: </span>
                {t.how}
              </p>
              <p className="mt-1.5 text-sm text-ink">
                <span className="font-semibold text-n3">Prejuízo possível: </span>
                {t.loss}
              </p>
            </article>
          ))}
        </div>
        <LockedThreatCards count={lockedCount} />
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold text-n1">O que a sua empresa ganha ao corrigir</h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {opportunities().map((o) => (
            <li key={o} className="flex gap-3 rounded-xl bg-ice/50 p-4 text-sm text-ink">
              <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-teal-strong text-xs font-bold text-white">
                ↑
              </span>
              {o}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
