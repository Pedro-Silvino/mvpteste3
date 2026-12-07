import type { SummaryItem, SummaryKind } from "@/lib/plain-summary";

// Resumo ilustrado: uma barra com os 12 cuidados básicos por situação e, abaixo, cada frase com o ícone do assunto.
// Só desenha o que recebe: nada aqui consulta o banco.
type Counts = { atende: number; parcial: number; nao_atende: number; sem_dado: number };

const SEGMENTS: { key: keyof Counts; label: string; bar: string; dot: string }[] = [
  { key: "atende", label: "em dia", bar: "bg-green-600", dot: "bg-green-600" },
  { key: "parcial", label: "em parte", bar: "bg-amber-500", dot: "bg-amber-500" },
  { key: "nao_atende", label: "pedem ação", bar: "bg-red-600", dot: "bg-red-600" },
  { key: "sem_dado", label: "sem informação", bar: "bg-slate-300", dot: "bg-slate-300" },
];

const ICON: Record<SummaryKind, React.ReactNode> = {
  nota: <path d="M4 17a8 8 0 1116 0M12 17l4-5" strokeLinecap="round" strokeLinejoin="round" />,
  controles: <path d="M5 12l5 5 9-10" strokeLinecap="round" strokeLinejoin="round" />,
  riscos: (
    <>
      <path d="M12 3l10 18H2L12 3z" strokeLinejoin="round" />
      <path d="M12 10v5m0 3h.01" strokeLinecap="round" />
    </>
  ),
  checagem: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
    </>
  ),
  foco: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
    </>
  ),
};

export function SummaryVisual({ counts, items }: { counts: Counts; items: SummaryItem[] }) {
  const total = SEGMENTS.reduce((n, s) => n + counts[s.key], 0) || 1;
  return (
    <div>
      <div role="img" aria-label={SEGMENTS.map((s) => `${counts[s.key]} ${s.label}`).join(", ")} className="flex h-3 w-full overflow-hidden rounded-full bg-line">
        {SEGMENTS.filter((s) => counts[s.key] > 0).map((s) => (
          <span key={s.key} className={`bar-seg ${s.bar}`} style={{ width: `${(counts[s.key] / total) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {SEGMENTS.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${s.dot}`} />
            <b className="text-n1">{counts[s.key]}</b> {s.label}
          </li>
        ))}
      </ul>

      <ul className="mt-5 space-y-3">
        {items.map((it) => (
          <li key={it.kind} className="flex gap-3">
            <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-ice text-teal-strong">
              <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
                {ICON[it.kind]}
              </svg>
            </span>
            <p className="pt-1 text-sm text-n1">{it.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
