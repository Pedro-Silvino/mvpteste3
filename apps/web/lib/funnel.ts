import { z } from "zod";

// Funil por origem (E5): contagens agregadas por parceiro/perfil. Sem dado pessoal, sem identificador de empresa.
export const STEPS = [
  { key: "iniciou", label: "Iniciou" },
  { key: "terminou", label: "Terminou o diagnóstico" },
  { key: "configurou", label: "Configurou o CNPJ" },
  { key: "gerou_analise", label: "Gerou análise" },
  { key: "pediu_plano", label: "Pediu plano" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];

const row = z.object({
  origem: z.string(),
  perfil: z.string(),
  iniciou: z.number().int().nonnegative(),
  terminou: z.number().int().nonnegative(),
  configurou: z.number().int().nonnegative(),
  gerou_analise: z.number().int().nonnegative(),
  pediu_plano: z.number().int().nonnegative(),
});
export type FunnelRow = z.infer<typeof row>;

export function parseFunnel(data: unknown): FunnelRow[] {
  const parsed = z.array(row).safeParse(data);
  return parsed.success ? parsed.data : [];
}

export function totals(rows: FunnelRow[]): Record<StepKey, number> {
  return Object.fromEntries(STEPS.map((s) => [s.key, rows.reduce((sum, r) => sum + r[s.key], 0)])) as Record<StepKey, number>;
}

// Share of the people who started that reached the step, as a whole percent. Nobody started => no percent (never NaN).
export function share(value: number, started: number): string {
  return started > 0 ? `${Math.round((value * 100) / started)}%` : "—";
}

// ?de=AAAA-MM-DD&ate=AAAA-MM-DD, default: the last 30 days. Anything invalid falls back to the default.
export function parseRange(de: string | null | undefined, ate: string | null | undefined, today: Date = new Date()): { from: string; to: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const ok = (v: string | null | undefined): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  const to = ok(ate) ? ate : iso(today);
  const from = ok(de) ? de : iso(new Date(Date.parse(to) - 29 * 24 * 3600 * 1000));
  return from <= to ? { from, to } : { from: to, to: from };
}
