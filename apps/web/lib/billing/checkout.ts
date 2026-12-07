import { z } from "zod";

// Regras puras do checkout: quem pode pedir o quê. O valor NUNCA vem daqui nem do navegador: o servidor lê plan_prices.
export const PLAN_RANK: Record<string, number> = { express: 0, core: 1, pro: 2, scale: 3 };

const planTier = z.object({ plan: z.enum(["core", "pro"]), tier: z.enum(["simples", "medio_p", "medio_m"]) });
const validPair = (v: { plan: string; tier: string }) => (v.plan === "core" ? v.tier === "simples" : v.tier === "medio_p" || v.tier === "medio_m");

export const cardCheckoutSchema = planTier.extend({ orgId: z.uuid(), acceptTerms: z.literal(true, { message: "Aceite os termos para continuar." }) }).refine(validPair, { message: "Plano inválido." });
export const pixPlanSchema = planTier.extend({ orgId: z.uuid(), acceptTerms: z.literal(true, { message: "Aceite os termos para continuar." }) }).refine(validPair, { message: "Plano inválido." });
export const pixReportSchema = z.object({ orgId: z.uuid() });

// Mensal paga no cartão (assinatura que renova); anual e avulso pagam por Pix (cada compra é única).
export const methodForPeriod = (period: "mensal" | "anual"): "card" | "pix" => (period === "mensal" ? "card" : "pix");

// Só vende plano maior que o atual (mesma regra de public.subscribe_plan); trocar para menor ou igual passa pela equipe.
export const canBuyPlan = (current: string | null | undefined, wanted: "core" | "pro") => (PLAN_RANK[wanted] ?? 0) > (PLAN_RANK[current ?? "express"] ?? 0);

export type CheckoutError = "login" | "forbidden" | "plan" | "price" | "cnpj" | "subscribed" | "unavailable";
export const CHECKOUT_MESSAGE: Record<CheckoutError, string> = {
  login: "Salve a sua conta com e-mail e senha para continuar.",
  forbidden: "Só o dono da empresa no Sentinela pode contratar.",
  plan: "A sua empresa já está neste plano ou em um maior. Para mudar, fale com a equipe DataDops.",
  price: "Esta opção não está disponível agora. Atualize a página e tente de novo.",
  cnpj: "Para pagar, informe primeiro o CNPJ da empresa em Empresa & Plano.",
  subscribed: "A sua empresa já tem uma assinatura ativa no cartão. Para mudar de plano, fale com a equipe DataDops.",
  unavailable: "Não conseguimos iniciar o pagamento agora. Tente de novo em alguns minutos.",
};
