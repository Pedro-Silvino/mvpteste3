import { FRAMEWORKS, type FrameworkId } from "./frameworks";
import { bandFor } from "./result";

// Análise rápida em linguagem de leigo, montada só com números que o painel já tem. Retrato na data da coleta: não afirma
// que a empresa está segura, em conformidade ou que será aceita por seguradora (CLAUDE.md §5).
export type SummaryInput = {
  score: number;
  counts: { atende: number; parcial: number; nao_atende: number; sem_dado: number };
  threats: { name: string; level: "Alto" | "Médio" | "Baixo" | "Sem dado" }[];
  scan10: string | null; // já formatada (ex.: "7,5"), vem de externalScore10
  frameworks: FrameworkId[];
};

const BAND_MEANING: Record<string, string> = {
  Exposta: "isso quer dizer que hoje há portas abertas para problemas comuns.",
  "Em construção": "isso quer dizer que parte do básico já existe, mas ainda há buracos importantes.",
  "Boa base": "isso quer dizer que o básico está bem encaminhado e faltam acabamentos.",
  Madura: "isso quer dizer que os controles básicos estão em dia; o desafio é manter.",
};

const join = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

export type SummaryKind = "nota" | "controles" | "riscos" | "checagem" | "foco";
export type SummaryItem = { kind: SummaryKind; text: string };

export function buildPlainSummaryItems(i: SummaryInput): SummaryItem[] {
  const band = bandFor(i.score).label;
  const lines: string[] = [];
  lines.push(`Sua nota de maturidade é ${i.score} de 100 (${band}): ${BAND_MEANING[band] ?? ""}`.trim());

  const total = i.counts.atende + i.counts.parcial + i.counts.nao_atende + i.counts.sem_dado;
  lines.push(
    `Dos ${total} cuidados básicos de segurança, ${i.counts.atende} de ${total} estão em dia, ${i.counts.parcial} estão em parte e ${i.counts.nao_atende} ainda pedem ação${i.counts.sem_dado ? `; ${i.counts.sem_dado} sem informação` : ""}.`,
  );

  const high = i.threats.filter((t) => t.level === "Alto" || t.level === "Médio").map((t) => t.name);
  lines.push(
    high.length > 0
      ? `Os riscos que mais pesam hoje: ${join(high.slice(0, 3))}.`
      : "Nenhum risco alto ou médio apareceu nas respostas e na checagem pública.",
  );

  lines.push(
    i.scan10 === null
      ? "A checagem pública do site e do e-mail ainda não tem leitura."
      : `Na checagem pública do site e do e-mail, a nota foi ${i.scan10} de 10 (são consultas abertas, as mesmas que qualquer pessoa poderia fazer).`,
  );

  const names = FRAMEWORKS.filter((f) => i.frameworks.includes(f.id)).map((f) => f.label);
  lines.push(`Você está avaliando: ${join(names)}. Os mesmos 12 cuidados servem de base para tudo o que você marcou.`);
  const kinds: SummaryKind[] = ["nota", "controles", "riscos", "checagem", "foco"];
  return lines.map((text, n) => ({ kind: kinds[n], text }));
}

export const buildPlainSummary = (i: SummaryInput): string[] => buildPlainSummaryItems(i).map((x) => x.text);
