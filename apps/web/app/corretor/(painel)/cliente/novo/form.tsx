"use client";

import Link from "next/link";
import { useActionState } from "react";
import { startClientDiagnostic, type ClientFormState } from "./actions";

export function ClientForm() {
  const [state, action, pending] = useActionState<ClientFormState, FormData>(startClientDiagnostic, {});
  const fe = state.fieldErrors ?? {};
  const err = (k: string) => (fe[k]?.length ? <p className="mt-1 text-sm text-red-700">{fe[k]![0]}</p> : null);
  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      <div>
        <label htmlFor="domain" className="block text-sm font-medium text-n1">Site ou domínio de e-mail do cliente</label>
        <input id="domain" name="domain" defaultValue={state.values?.domain} placeholder="empresadocliente.com.br" required inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="field" />
        <p className="mt-1 text-xs text-muted">Usamos só para checar o e-mail e o site (consultas públicas).</p>
        {err("domain")}
      </div>
      <div>
        <label className="flex items-start gap-3 text-sm text-ink">
          <input type="checkbox" name="authorized" required className="mt-1 h-4 w-4 accent-teal-strong" />
          <span>Confirmo que o cliente me autorizou a fazer o diagnóstico em nome dele.</span>
        </label>
        {err("authorized")}
      </div>
      <div>
        <label className="flex items-start gap-3 text-sm text-ink">
          <input type="checkbox" name="acceptTerms" required className="mt-1 h-4 w-4 accent-teal-strong" />
          <span>
            Li e aceito os <Link href="/termos" target="_blank" className="link">Termos de uso</Link> e o{" "}
            <Link href="/privacidade" target="_blank" className="link">Aviso de privacidade</Link>, e autorizo a DataDops a fazer consultas públicas (DNS, certificado e cabeçalhos do site) no domínio informado.
          </span>
        </label>
        {err("acceptTerms")}
      </div>
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn-primary w-full text-base">
        {pending ? "Criando..." : "Começar o diagnóstico do cliente"}
      </button>
    </form>
  );
}
