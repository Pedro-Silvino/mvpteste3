"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { formatBrl, PLACEHOLDER_PRICE_NOTE, PRICES_ARE_PLACEHOLDERS, priceBrl, type BillablePlan } from "@/lib/billing/prices";
import { PLANS, plansOnOffer, type PaidPlanId, type ProposalChoice } from "@/lib/plans";
import { requestPlan } from "../resultado/actions";
import { startCheckout, type CheckoutState } from "./planos/actions";

function CheckoutButton({ orgId, plan }: { orgId: string; plan: BillablePlan }) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(startCheckout, {});
  return (
    <form action={action} className="mt-3">
      <input type="hidden" name="orgId" value={orgId} />
      <input type="hidden" name="plan" value={plan} />
      <button type="submit" disabled={pending} className="btn-primary w-full">
        {pending ? "Abrindo pagamento…" : `Assinar ${formatBrl(priceBrl(plan))} por mês`}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {state.error}
        </p>
      )}
    </form>
  );
}

export function PlanCards({
  orgId,
  currentPlan,
  requestedPlan,
  requestedAudit,
  anonymous,
}: {
  orgId: string;
  currentPlan: string;
  requestedPlan: PaidPlanId | null;
  requestedAudit: boolean;
  anonymous: boolean;
}) {
  const [requested, setRequested] = useState<ProposalChoice | null>(requestedAudit ? "auditoria" : requestedPlan);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [, start] = useTransition();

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

  function action(choice: ProposalChoice, label: string) {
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
              {action("auditoria", "Quero uma auditoria")}
            </div>
          </article>
          <article className="flex flex-col rounded-2xl border border-line bg-white p-6 shadow-sm">
            <h3 className="font-display text-xl font-extrabold text-n1">Plataforma guiada</h3>
            <p className="mt-1 text-sm text-muted">
              Você segue pelo painel, com o passo a passo, e a plataforma acompanha a parte externa todo mês. Escolha o plano abaixo.
            </p>
            <div className="mt-auto pt-5">
              <a href="#planos" className="btn-secondary w-full text-center">Ver os planos</a>
            </div>
          </article>
        </div>
      </section>

      <section id="planos" aria-labelledby="planos-titulo">
        <h2 id="planos-titulo" className="text-lg font-bold text-n1">Planos da plataforma</h2>
        {PRICES_ARE_PLACEHOLDERS && <p className="mt-2 text-sm text-muted">{PLACEHOLDER_PRICE_NOTE}</p>}
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {plansOnOffer().map((p) => {
            const current = p.id === currentPlan;
            const wanted = requested === p.id;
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
                      <span aria-hidden className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-ice text-[10px] font-bold text-teal-strong">✓</span>
                      {i}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 border-t border-line pt-4">
                  <p className="text-sm font-semibold text-n3">
                    {p.id === "express" ? "Sem custo" : p.id === "core" || p.id === "pro" ? `${formatBrl(priceBrl(p.id))} por mês` : "Fora deste lançamento"}
                  </p>
                  {(p.id === "core" || p.id === "pro") && !current && (
                    anonymous ? (
                      <div className="mt-3">
                        <Link href="/conta" className="btn-secondary">
                          Criar conta para assinar
                        </Link>
                      </div>
                    ) : (
                      <CheckoutButton orgId={orgId} plan={p.id} />
                    )
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {requested && (
        <p role="status" className="rounded-xl bg-ice px-4 py-3 text-sm text-n1">
          Pedido de <b>{requested === "auditoria" ? "auditoria com profissional" : `plano ${PLANS.find((p) => p.id === requested)?.name}`}</b> recebido. A equipe DataDops responde pelo e-mail da conta.
        </p>
      )}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}
