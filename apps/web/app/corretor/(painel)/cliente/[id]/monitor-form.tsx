"use client";

import { useActionState } from "react";
import { disableMonitoringAction, enableMonitoringAction, type MonitorState } from "./monitor-actions";

export function MonitorForm({ clientOrg, active, mode }: { clientOrg: string; active: boolean; mode: "direto" | "parceiro" }) {
  const [state, action, pending] = useActionState<MonitorState, FormData>(enableMonitoringAction.bind(null, clientOrg), {});
  return (
    <div className="space-y-4">
      <form action={action} className="space-y-4" noValidate>
        <div>
          <label htmlFor="mon-email" className="block text-sm font-semibold text-n1">
            E-mail do cliente <span className="font-normal text-muted">(obrigatório só no envio direto)</span>
          </label>
          <input id="mon-email" name="email" type="email" autoComplete="off" className="field" />
          <p className="mt-1 text-xs text-muted">Guardamos só este endereço, e ele é apagado se o cliente pedir para parar.</p>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold text-n1">O relatório mensal vai</legend>
          <label className="mt-1 flex items-center gap-2 text-sm">
            <input type="radio" name="mode" value="parceiro" defaultChecked={mode === "parceiro"} /> primeiro para mim
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="mode" value="direto" defaultChecked={mode === "direto"} /> direto ao cliente
          </label>
        </fieldset>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="authorized" className="mt-1 h-4 w-4 accent-teal-strong" />
          <span>Declaro que o cliente autorizou o monitoramento mensal do domínio (só consultas públicas) e o envio destes e-mails.</span>
        </label>
        {state.error && (
          <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {state.error}
          </p>
        )}
        {state.ok && (
          <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
            Monitoramento ligado.{state.extra ? " Este cliente passa do que o seu plano inclui e fica registrado como extra." : ""}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn-primary px-6">
          {pending ? "Salvando…" : active ? "Atualizar" : "Ligar monitoramento"}
        </button>
      </form>
      {active && (
        <form action={disableMonitoringAction.bind(null, clientOrg)}>
          <button type="submit" className="link tap text-sm">
            Pausar monitoramento
          </button>
        </form>
      )}
    </div>
  );
}
