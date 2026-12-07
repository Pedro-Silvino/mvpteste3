"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { PLANS, REQUESTABLE_PLANS, type PaidPlanId, type ProposalChoice } from "@/lib/plans";
import {
  annualSavings,
  effectivePrices,
  formatBRL,
  MEDIO_TIERS,
  monthlyEquivalent,
  priceFor,
  tierFor,
  type MedioSize,
  type Period,
  type PriceRow,
  type SoldPlan,
} from "@/lib/pricing";
import { methodForPeriod } from "@/lib/billing/checkout";
import { requestPlan } from "../resultado/actions";
import { CardCheckout } from "./checkout-card";
import { PixCheckout } from "./checkout-pix";
import { subscribePlan } from "./planos/actions";

const isRequestable = (id: string): id is PaidPlanId => (REQUESTABLE_PLANS as readonly string[]).includes(id);
const isSold = (id: string): id is SoldPlan => id === "core" || id === "pro";
const RANK: Record<string, number> = { express: 0, core: 1, pro: 2, scale: 3 };

export function PlanCards({
  orgId,
  currentPlan,
  requestedPlan,
  requestedAudit,
  anonymous,
  prices,
  billing = { card: false, pix: false },
}: {
  orgId: string;
  currentPlan: string;
  requestedPlan: PaidPlanId | null;
  requestedAudit: boolean;
  anonymous: boolean;
  prices: PriceRow[];
  // Métodos de pagamento online ligados (chaves configuradas no servidor). Sem nenhum, vale a contratação antiga (sem cobrança).
  billing?: { card: boolean; pix: boolean };
}) {
  // Proposal flow: audit with a professional, Médio above 100 people, and the fallback while there are no prices.
  const [requested, setRequested] = useState<ProposalChoice | null>(requestedAudit ? "auditoria" : requestedPlan);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [, start] = useTransition();
  // Immediate hiring.
  const [period, setPeriod] = useState<Period>("mensal");
  const [size, setSize] = useState<MedioSize>("ate20");
  const [confirming, setConfirming] = useState<SoldPlan | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [hired, setHired] = useState<{ plan: string; billingStatus: string } | null>(null);

  // `prices` vem do banco e é o que vale para CONTRATAR. Para MOSTRAR, usa-se a tabela de lançamento quando o banco ainda não tem preço.
  const shownPrices = effectivePrices(prices);
  const hasPrices = (id: SoldPlan) => prices.some((p) => p.plan === id);
  const hasShown = (id: SoldPlan) => shownPrices.some((p) => p.plan === id);

  function choose(choice: ProposalChoice) {
    setError(null);
    setPending(choice);
    start(async () => {
      const r = await requestPlan(orgId, choice);
      setPending(null);
      if (r.ok) setRequested(choice);
      else setError(r.needsAccount ? "Salve a sua conta com e-mail e senha para continuar." : "Não conseguimos enviar o pedido. Tente de novo.");
    });
  }

  function confirm(plan: SoldPlan) {
    const tier = tierFor(plan, size);
    if (!tier) return;
    setError(null);
    setPending(`hire-${plan}`);
    start(async () => {
      const r = await subscribePlan({ orgId, plan, tier, period, acceptTerms: accepted });
      setPending(null);
      if (r.ok) {
        setHired({ plan, billingStatus: r.billingStatus });
        setConfirming(null);
        setAccepted(false);
      } else setError(r.error);
    });
  }

  function proposal(choice: ProposalChoice, label: string) {
    if (anonymous)
      return (
        <Link href="/conta" className="btn-secondary">
          Criar conta para continuar
        </Link>
      );
    const wanted = requested === choice;
    return (
      <button type="button" onClick={() => choose(choice)} disabled={pending !== null || wanted} className="btn-primary w-full">
        {pending === choice ? "Enviando…" : wanted ? "Pedido enviado" : label}
      </button>
    );
  }

  const planName = (id: string) => PLANS.find((p) => p.id === id)?.name ?? id;

  return (
    <div className="space-y-8">
      <section aria-labelledby="funil">
        <h2 id="funil" className="text-lg font-bold text-n1">Como você quer seguir?</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <article className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${requested === "auditoria" ? "border-amber-300 ring-2 ring-amber-200" : "border-line"}`}>
            <h3 className="font-display text-xl font-extrabold text-n1">Auditoria com um profissional</h3>
            <p className="mt-1 text-sm text-muted">
              Um profissional da DataDops analisa o ambiente com você e orienta o que corrigir. Indicado para quem prefere ter alguém conduzindo.
            </p>
            <div className="mt-auto pt-5">
              <p className="mb-3 text-sm font-semibold text-n3">Proposta sob medida</p>
              {proposal("auditoria", "Quero uma auditoria")}
            </div>
          </article>
          <article className="flex flex-col rounded-2xl border border-line bg-white p-6 shadow-sm">
            <h3 className="font-display text-xl font-extrabold text-n1">Plataforma guiada</h3>
            <p className="mt-1 text-sm text-muted">
              Você segue pelo painel, com o passo a passo, e a plataforma acompanha a parte externa todo mês. Escolha o plano abaixo e contrate na hora.
            </p>
            <div className="mt-auto pt-5">
              <a href="#planos" className="btn-secondary w-full text-center">Ver os planos</a>
            </div>
          </article>
        </div>
      </section>

      <section id="planos" aria-labelledby="planos-titulo">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="planos-titulo" className="text-lg font-bold text-n1">Planos da plataforma</h2>
          {(hasShown("core") || hasShown("pro")) && (
            <div role="radiogroup" aria-label="Periodicidade da cobrança" className="inline-flex rounded-xl border border-line bg-white p-1 text-sm font-semibold">
              {(["mensal", "anual"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={period === p}
                  onClick={() => setPeriod(p)}
                  className={`tap rounded-lg px-4 ${period === p ? "bg-teal-strong text-white" : "text-n3 hover:bg-ice"}`}
                >
                  {p === "mensal" ? "Mensal" : "Anual · 2 meses grátis"}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {PLANS.map((p) => {
            const current = p.id === currentPlan;
            const covered = RANK[p.id] <= RANK[currentPlan]; // the company already has this plan or a bigger one
            const priced = isSold(p.id) && hasPrices(p.id); // dá para contratar na hora
            const shown = isSold(p.id) && hasShown(p.id); // tem valor para mostrar
            const tier = isSold(p.id) ? tierFor(p.id, size) : null;
            const row = isSold(p.id) && tier ? priceFor(shownPrices, p.id, tier, period) : null;
            const monthly = isSold(p.id) && tier ? priceFor(shownPrices, p.id, tier, "mensal") : null;
            const wanted = requested === p.id && !priced;
            const isOpen = confirming === p.id;
            return (
              <article
                key={p.id}
                className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm transition ${p.comingSoon ? "opacity-75" : ""} ${
                  current ? "border-teal ring-2 ring-teal/30" : wanted ? "border-amber-300 ring-2 ring-amber-200" : "border-line"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-xl font-extrabold text-n1">{p.name}</h3>
                    <p className="mt-0.5 text-sm text-muted">{p.forWho}</p>
                  </div>
                  {current && <span className="shrink-0 rounded-full bg-teal-strong px-3 py-1 text-xs font-semibold text-white">Seu plano</span>}
                  {!current && wanted && <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Pedido enviado</span>}
                  {p.comingSoon && <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Em breve</span>}
                </div>

                <ul className="mt-5 flex-1 space-y-2 text-sm text-ink">
                  {p.includes.map((i) => (
                    <li key={i} className="flex gap-2.5">
                      <span aria-hidden className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-ice text-xs font-bold text-teal-strong">✓</span>
                      {i}
                    </li>
                  ))}
                </ul>

                {p.id === "pro" && shown && !covered && (
                  <fieldset className="mt-5">
                    <legend className="text-sm font-semibold text-n1">Quantos funcionários a empresa tem?</legend>
                    <div className="mt-2 space-y-1">
                      {MEDIO_TIERS.map((t) => (
                        <label key={t.id} className="tap flex cursor-pointer items-center gap-2.5 text-sm text-ink">
                          <input type="radio" name={`size-${p.id}`} checked={size === t.id} onChange={() => setSize(t.id)} className="h-4 w-4 accent-teal-strong" />
                          {t.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}

                <div className="mt-6 border-t border-line pt-4">
                  {p.id === "express" ? (
                    <p className="text-sm font-semibold text-n3">
                      <span className="text-2xl font-extrabold text-n1">R$ 0</span> · Sem custo
                    </p>
                  ) : p.comingSoon ? (
                    <p className="text-sm font-semibold text-n3">Lançamento futuro</p>
                  ) : !shown ? (
                    <p className="text-sm font-semibold text-n3">Proposta sob medida</p>
                  ) : p.id === "pro" && size === "acima100" ? (
                    <p className="text-sm font-semibold text-n3">Sob consulta · a equipe monta a proposta para o tamanho da sua empresa</p>
                  ) : row ? (
                    <div>
                      <p>
                        <span className="text-3xl font-extrabold text-n1">{formatBRL(row.price_cents)}</span>
                        <span className="text-sm text-muted">/{period === "mensal" ? "mês" : "ano"}</span>
                      </p>
                      {period === "anual" && monthly && (
                        <p className="mt-0.5 text-xs text-muted">
                          2 meses grátis (economia de {formatBRL(annualSavings(monthly.price_cents, row.price_cents))}) · cerca de {formatBRL(monthlyEquivalent(row.price_cents))}/mês
                        </p>
                      )}
                      {!priced && <p className="mt-1 text-xs text-muted">Valor de lançamento. A equipe DataDops confirma a contratação com você.</p>}
                    </div>
                  ) : (
                    <p className="text-sm font-semibold text-n3">Proposta sob medida</p>
                  )}

                  {isSold(p.id) && !covered && (
                    <div className="mt-3">
                      {anonymous ? (
                        <Link href="/conta" className="btn-secondary">
                          Criar conta para continuar
                        </Link>
                      ) : !priced ? (
                        isRequestable(p.id) && proposal(p.id, "Quero este plano")
                      ) : p.id === "pro" && size === "acima100" ? (
                        proposal("pro", "Falar com a equipe")
                      ) : row && !isOpen ? (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirming(p.id as SoldPlan);
                            setAccepted(false);
                            setError(null);
                          }}
                          aria-expanded={false}
                          className="btn-primary w-full"
                        >
                          Contratar agora
                        </button>
                      ) : null}
                    </div>
                  )}

                  {isOpen && row && isSold(p.id) && (
                    <div role="group" aria-label={`Confirmar contratação do plano ${p.name}`} className="mt-3 rounded-xl bg-ice/60 p-4 text-sm">
                      <p className="font-semibold text-n1">
                        Plano {p.name}
                        {p.id === "pro" ? ` · ${MEDIO_TIERS.find((t) => t.id === size)?.label}` : ""} · {period === "mensal" ? "mensal" : "anual"} · {formatBRL(row.price_cents)}
                        {period === "mensal" ? "/mês" : "/ano"}
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        {billing.card || billing.pix
                          ? "O plano é liberado assim que o pagamento for confirmado."
                          : "O plano é liberado agora. A forma de pagamento será confirmada com você antes da primeira cobrança."}
                      </p>
                      <label className="tap mt-3 flex cursor-pointer items-start gap-2.5 text-ink">
                        <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-teal-strong" />
                        <span>
                          Li e aceito os{" "}
                          <Link href="/termos" target="_blank" className="link">Termos de uso</Link> e o{" "}
                          <Link href="/privacidade" target="_blank" className="link">Aviso de privacidade</Link>.
                        </span>
                      </label>
                      {billing.card || billing.pix ? (
                        <div className="mt-3 space-y-3">
                          {(() => {
                            const method = methodForPeriod(period);
                            const tierId = tierFor(p.id as SoldPlan, size);
                            if (!tierId || (method === "card" ? !billing.card : !billing.pix))
                              return <p className="text-sm text-n3">{method === "card" ? "O pagamento no cartão não está disponível agora." : "O pagamento anual por Pix não está disponível agora. Escolha o plano mensal, no cartão."}</p>;
                            return method === "card" ? (
                              <CardCheckout orgId={orgId} plan={p.id as "core" | "pro"} tier={tierId} acceptTerms={accepted} />
                            ) : (
                              <PixCheckout mode="plano" orgId={orgId} plan={p.id as "core" | "pro"} tier={tierId} acceptTerms={accepted} label="Pagar anual com Pix" />
                            );
                          })()}
                          <button type="button" onClick={() => setConfirming(null)} className="btn-secondary">
                            Cancelar
                          </button>
                        </div>
                      ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                          <button type="button" onClick={() => confirm(p.id as SoldPlan)} disabled={!accepted || pending !== null} className="btn-primary">
                            {pending === `hire-${p.id}` ? "Contratando…" : "Confirmar contratação"}
                          </button>
                          <button type="button" onClick={() => setConfirming(null)} disabled={pending !== null} className="btn-secondary">
                            Cancelar
                          </button>
                      </div>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {hired && (
        <p role="status" className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900">
          {hired.billingStatus === "aguardando_pagamento" ? (
            <>Contratação do plano <b>{planName(hired.plan === "express" ? "pro" : hired.plan)}</b> registrada. O plano é liberado quando o pagamento for confirmado.</>
          ) : (
            <>Plano <b>{planName(hired.plan)}</b> contratado e liberado. Você já pode usar tudo o que está incluso.</>
          )}
        </p>
      )}
      {requested && (
        <p role="status" className="rounded-xl bg-ice px-4 py-3 text-sm text-n1">
          Pedido de <b>{requested === "auditoria" ? "auditoria com profissional" : `plano ${planName(requested)}`}</b> recebido. A equipe DataDops responde pelo e-mail da conta.
        </p>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}
