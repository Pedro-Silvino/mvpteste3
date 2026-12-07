import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PriceRow } from "./pricing";

vi.mock("../app/resultado/actions", () => ({ requestPlan: async () => ({ ok: true }) }));
vi.mock("../app/painel/planos/actions", () => ({ subscribePlan: async () => ({ ok: true, plan: "pro", billingStatus: "sem_cobranca" }) }));

import { PlanCards } from "../app/painel/plan-cards";

const PRICES: PriceRow[] = [
  { plan: "core", tier: "simples", period: "mensal", price_cents: 14900 },
  { plan: "core", tier: "simples", period: "anual", price_cents: 149000 },
  { plan: "pro", tier: "medio_p", period: "mensal", price_cents: 39000 },
  { plan: "pro", tier: "medio_p", period: "anual", price_cents: 390000 },
  { plan: "pro", tier: "medio_m", period: "mensal", price_cents: 79000 },
  { plan: "pro", tier: "medio_m", period: "anual", price_cents: 790000 },
];
const ORG = "6f1c1b2e-3c1d-4a6e-9d7a-1b2c3d4e5f60";

function render(over: Partial<Parameters<typeof PlanCards>[0]> = {}) {
  const html = renderToStaticMarkup(
    createElement(PlanCards, { orgId: ORG, currentPlan: "express", requestedPlan: null, requestedAudit: false, anonymous: false, prices: PRICES, ...over }),
  );
  return html.replace(/\u00a0/g, " ");
}
const count = (html: string, s: string) => html.split(s).length - 1;

describe("plans with prices", () => {
  const html = render();

  it("shows the price of each plan and 'R$ 0' for the free one", () => {
    expect(html).toContain("R$ 0");
    expect(html).toContain("R$ 149");
    expect(html).toContain("R$ 390"); // Médio, up to 20 people, monthly
    expect(html).toContain("/mês");
  });

  it("offers immediate hiring instead of a request", () => {
    expect(count(html, "Contratar agora")).toBe(2);
    expect(html).not.toContain("Pedido enviado");
    expect(html).not.toContain("Quero este plano");
  });

  it("keeps 'Proposta sob medida' only for the audit with a professional", () => {
    expect(count(html, "Proposta sob medida")).toBe(1);
  });

  it("lets the person switch between monthly and annual, with the two free months", () => {
    expect(html).toContain("Mensal");
    expect(html).toContain("Anual");
    expect(html).toContain("2 meses grátis");
  });

  it("asks how many people work at the company, because the Médio price depends on it", () => {
    expect(html).toContain("Até 20 funcionários");
    expect(html).toContain("De 21 a 100 funcionários");
    expect(html).toContain("Mais de 100 funcionários");
  });

  it("does not show the confirmation until the person chooses to hire", () => {
    expect(html).not.toContain("Confirmar contratação");
  });

  it("keeps the PRO plan as coming soon, with no price", () => {
    expect(html).toContain("Em breve");
    expect(html).toContain("Lançamento futuro");
  });

  it("never uses the words the brand rules forbid", () => {
    for (const w of ["empresa segura", "100% seguro", "risco zero", "garantia de aceitação", "desconto no seguro", "blindagem"]) {
      expect(html.toLowerCase()).not.toContain(w);
    }
  });
});

describe("plans without prices in the database (migration not applied yet)", () => {
  const html = render({ prices: [] });
  it("shows the launch prices but only lets the person ask for the plan (no instant hiring without database prices)", () => {
    expect(html).not.toContain("Contratar agora");
    expect(html).toContain("Quero este plano");
    expect(html).toMatch(/R\$.149/); // Simples, valor de lançamento
    expect(html).toContain("Valor de lançamento");
    expect(count(html, "Proposta sob medida")).toBe(1); // só a auditoria
  });
});

describe("who sees what", () => {
  it("asks an anonymous visitor to save the account before hiring", () => {
    const html = render({ anonymous: true });
    expect(html).toContain("Criar conta para continuar");
    expect(html).not.toContain("Contratar agora");
  });

  it("marks the current plan and offers nothing at or below it", () => {
    const html = render({ currentPlan: "pro" });
    expect(html).toContain("Seu plano");
    expect(html).not.toContain("Contratar agora");
  });

  it("on the Simples plan, only the Médio can still be hired", () => {
    const html = render({ currentPlan: "core" });
    expect(count(html, "Contratar agora")).toBe(1);
  });
});
