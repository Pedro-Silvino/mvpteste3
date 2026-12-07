import { z } from "zod";

// Prices live in the database (public.plan_prices): the amount charged never comes from the browser, and changing a
// price is an UPDATE, not a deploy. Values are a hypothesis under validation (D48). Without a row the plan falls back to
// "Proposta sob medida", so the screen is safe before the migration is applied.

export type SoldPlan = "core" | "pro";
export type Tier = "simples" | "medio_p" | "medio_m";
export type Period = "mensal" | "anual";

const priceRow = z.object({
  plan: z.enum(["core", "pro"]),
  tier: z.enum(["simples", "medio_p", "medio_m"]),
  period: z.enum(["mensal", "anual"]),
  price_cents: z.number().int().positive(),
});
export type PriceRow = z.infer<typeof priceRow>;

// Reads whatever the query returned: bad rows are dropped, a missing table or an error becomes "no prices".
export function parsePrices(raw: unknown): PriceRow[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    const parsed = priceRow.safeParse(r);
    return parsed.success ? [parsed.data] : [];
  });
}

// Preços de lançamento (D48, HIPÓTESE em validação): aparecem na página inicial antes de o banco responder. O valor
// COBRADO continua vindo só de public.plan_prices (subscribe_plan); estes números são só de vitrine.
export const LAUNCH_PRICES: PriceRow[] = [
  { plan: "core", tier: "simples", period: "mensal", price_cents: 14900 },
  { plan: "core", tier: "simples", period: "anual", price_cents: 149000 },
  { plan: "pro", tier: "medio_p", period: "mensal", price_cents: 39000 },
  { plan: "pro", tier: "medio_p", period: "anual", price_cents: 390000 },
  { plan: "pro", tier: "medio_m", period: "mensal", price_cents: 79000 },
  { plan: "pro", tier: "medio_m", period: "anual", price_cents: 790000 },
];

// O banco manda quando tem preço; sem preço (tabela ausente ou vazia), vale a tabela de lançamento.
export function effectivePrices(fromDb: PriceRow[]): PriceRow[] {
  return fromDb.length > 0 ? fromDb : LAUNCH_PRICES;
}

export function priceFor(prices: PriceRow[], plan: SoldPlan, tier: Tier, period: Period): PriceRow | null {
  return prices.find((p) => p.plan === plan && p.tier === tier && p.period === period) ?? null;
}

const brlWhole = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const brlCents = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function formatBRL(cents: number): string {
  return (cents % 100 === 0 ? brlWhole : brlCents).format(cents / 100);
}

// Annual = ten monthly payments (two months free).
export function annualSavings(monthlyCents: number, annualCents: number): number {
  return Math.max(0, monthlyCents * 12 - annualCents);
}

// What the annual price comes to per month, rounded to whole reais (shown as "cerca de").
export function monthlyEquivalent(annualCents: number): number {
  return Math.round(annualCents / 12 / 100) * 100;
}

// Company size for the Médio plan. Above 100 people there is no list price: the team talks to the company.
export type MedioSize = "ate20" | "de21a100" | "acima100";
export const MEDIO_TIERS: { id: MedioSize; label: string }[] = [
  { id: "ate20", label: "Até 20 funcionários" },
  { id: "de21a100", label: "De 21 a 100 funcionários" },
  { id: "acima100", label: "Mais de 100 funcionários" },
];

export function tierFor(plan: SoldPlan, size: MedioSize): Tier | null {
  if (plan === "core") return "simples";
  if (size === "ate20") return "medio_p";
  if (size === "de21a100") return "medio_m";
  return null;
}

// Maps the exceptions of public.subscribe_plan to a message; never echoes database text.
export function subscribeErrorMessage(dbMessage: string | undefined): string {
  const m = dbMessage ?? "";
  if (m.includes("account_required")) return "Salve a sua conta com e-mail e senha para contratar.";
  if (m.includes("forbidden")) return "Só o dono da empresa no Sentinela pode contratar um plano.";
  if (m.includes("already_on_plan")) return "A sua empresa já está neste plano ou em um maior. Para mudar, fale com a equipe DataDops.";
  if (m.includes("terms_required")) return "Aceite os termos para contratar.";
  if (m.includes("invalid_plan")) return "Esta opção não está disponível agora. Atualize a página e tente de novo.";
  return "Não conseguimos concluir a contratação agora. Tente de novo em alguns minutos.";
}

// Linha curta para a Visão Geral: "Simples R$ 149/mês · Médio a partir de R$ 390/mês". Vazia se não houver valor.
export function startingPriceLine(prices: PriceRow[]): string {
  const list = effectivePrices(prices);
  const simples = priceFor(list, "core", "simples", "mensal");
  const medio = priceFor(list, "pro", "medio_p", "mensal");
  const parts = [simples && `Simples ${formatBRL(simples.price_cents)}/mês`, medio && `Médio a partir de ${formatBRL(medio.price_cents)}/mês`];
  return parts.filter(Boolean).join(" · ");
}
