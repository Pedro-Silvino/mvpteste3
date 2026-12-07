import { FREE_RETENTION_DAYS } from "./offer";

// Plans for the launch. Prices are NOT here: they live in public.plan_prices (D48) so the amount charged never comes from
// the browser and a price change is an UPDATE. Without a price row the screen falls back to "Proposta sob medida" (CLAUDE.md §5, D10).
// express = free; core = Simples (monthly outside monitoring); pro = Médio (guided process: gaps and how to fix,
// evidence, documents, collector, insurer dossier); scale = PRO, coming later (immutable vault, questionnaires, vendors).
// Same ids as the database check on organizations.plan. Simples and Médio are hired in the panel (subscribe_plan).
export type PlanId = "express" | "core" | "pro" | "scale";
export const PAID_PLANS = ["core", "pro", "scale"] as const;
export const REQUESTABLE_PLANS = ["core", "pro"] as const;
export type PaidPlanId = (typeof REQUESTABLE_PLANS)[number];
// What the funnel can ask for: a plan, or an audit with a professional.
export type ProposalChoice = PaidPlanId | "auditoria";

export type Plan = { id: PlanId; name: string; forWho: string; includes: string[]; comingSoon?: boolean };

export const PLANS: Plan[] = [
  {
    id: "express",
    name: "Grátis",
    forWho: "Para conhecer a nota da sua empresa",
    includes: [
      "Nota de maturidade em segurança",
      "Checagem pública do e-mail e do site",
      "Relatório gratuito em PDF",
      `Relatório e respostas guardados por ${FREE_RETENTION_DAYS} dias`,
    ],
  },
  {
    id: "core",
    name: "Simples",
    forWho: "Para acompanhar a parte externa da empresa todo mês",
    includes: [
      "Tudo do Grátis",
      "Checagem pública do e-mail e do site repetida todo mês",
      "Alertas quando algo piora",
      "Relatório mensal de uma página",
    ],
  },
  {
    id: "pro",
    name: "Médio",
    forWho: "Para resolver e provar: processo guiado, com evidências",
    includes: [
      "Tudo do Simples",
      "Quais são as lacunas, uma a uma, e como resolver cada uma",
      "Envio de evidências, com data e código de verificação",
      "Kits de documentos e orientações para a TI",
      "Coletor que confere os computadores da empresa",
      "Verificação de portas abertas na internet (com a sua autorização)",
      "Dossiê para a seguradora de ciberseguro",
    ],
  },
  {
    id: "scale",
    name: "PRO",
    forWho: "Em breve: para quem gerencia muitos clientes e fornecedores",
    includes: ["Tudo do Médio", "Cofre de evidências que não se altera", "Respostas assistidas a questionários", "Gestão de fornecedores"],
    comingSoon: true,
  },
];

export function isPaidPlan(plan: string | null | undefined): boolean {
  return !!plan && (PAID_PLANS as readonly string[]).includes(plan);
}

// Médio onward: the guided process (gaps with fix steps, evidence, documents, collector, dossier).
// Same rule as public.org_is_pro.
export function isGuidedPlan(plan: string | null | undefined): boolean {
  return plan === "pro" || plan === "scale";
}

export function planName(plan: string | null | undefined): string {
  return PLANS.find((p) => p.id === plan)?.name ?? "Grátis";
}
