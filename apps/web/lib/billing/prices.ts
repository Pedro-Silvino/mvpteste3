// PLACEHOLDER. Pedro replaces these reais amounts before any real charge.
// The flag stays true until he removes it in the same edit.
export const PRICES_ARE_PLACEHOLDERS = true;

export const PLAN_PRICES_BRL = {
  core: 1,
  pro: 2,
} as const;

export type BillablePlan = keyof typeof PLAN_PRICES_BRL;

export const PLACEHOLDER_PRICE_NOTE =
  "Valor provisório para o sandbox. Troque os números em apps/web/lib/billing/prices.ts antes de cobrar um cliente.";

export function isBillablePlan(value: string): value is BillablePlan {
  return value === "core" || value === "pro";
}

export function priceBrl(plan: BillablePlan): number {
  return PLAN_PRICES_BRL[plan];
}

export function formatBrl(reais: number): string {
  const [whole, frac] = reais.toFixed(2).split(".");
  return `R$ ${whole},${frac}`;
}
