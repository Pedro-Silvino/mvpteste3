"use client";

import { useActionState } from "react";
import { stopMonitoring, type StopState } from "./actions";

export function StopForm({ client, sig }: { client: string; sig: string }) {
  const [state, action, pending] = useActionState<StopState, FormData>(stopMonitoring.bind(null, client, sig), {});
  if (state.done) {
    return (
      <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
        Pronto. Você não vai mais receber os e-mails do monitoramento mensal e apagamos o seu endereço de e-mail do monitoramento.
      </p>
    );
  }
  return (
    <form action={action} className="space-y-4">
      {state.error && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn-primary px-6">
        {pending ? "Enviando…" : "Parar de receber"}
      </button>
    </form>
  );
}
