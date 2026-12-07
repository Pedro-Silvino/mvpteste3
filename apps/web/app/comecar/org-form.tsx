"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { defaultFrameworksFor, FRAMEWORKS, type FrameworkId } from "@/lib/frameworks";
import { SECTORS } from "@/lib/validation/organization";
import { TurnstileWidget } from "@/app/_components/turnstile-widget";
import { createOrganization, type FormState } from "./actions";

function FieldError({ id, messages }: { id: string; messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p id={id} className="mt-1 text-sm text-red-700">
      {messages[0]}
    </p>
  );
}

export function OrgForm({ partnerName, profileId, initialSector = "" }: { partnerName?: string | null; profileId?: string | null; initialSector?: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createOrganization, {});
  const v = state.values ?? {};
  const fe = state.fieldErrors ?? {};
  // A atividade decide o que já vem marcado (cartório -> provimento do CNJ; indicado por corretor -> ciberseguro). A pessoa pode ajustar.
  const [sector, setSector] = useState(v.sector ?? initialSector);
  const [picked, setPicked] = useState<FrameworkId[]>(() => defaultFrameworksFor({ sector: v.sector ?? initialSector, referredByBroker: !!partnerName }));
  const toggle = (id: FrameworkId) => setPicked((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      {profileId && <input type="hidden" name="perfil" value={profileId} />}
      <div>
        <label htmlFor="domain" className="block text-sm font-medium text-n1">Site ou domínio do e-mail da empresa</label>
        <input
          id="domain"
          name="domain"
          defaultValue={v.domain}
          placeholder="suaempresa.com.br"
          required
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={fe.domain ? true : undefined}
          aria-describedby={fe.domain ? "domain-hint domain-error" : "domain-hint"}
          className="field"
        />
        <p id="domain-hint" className="mt-1 text-xs text-muted">Usamos só para checar o e-mail e o site (consultas públicas).</p>
        <FieldError id="domain-error" messages={fe.domain} />
      </div>

      <div>
        <label htmlFor="sector" className="block text-sm font-medium text-n1">Qual é a atividade da empresa?</label>
        <select
          id="sector"
          name="sector"
          value={sector}
          onChange={(e) => {
            setSector(e.target.value);
            setPicked(defaultFrameworksFor({ sector: e.target.value, referredByBroker: !!partnerName }));
          }}
          required
          aria-invalid={fe.sector ? true : undefined}
          aria-describedby={fe.sector ? "sector-error" : undefined}
          className="field"
        >
          <option value="">Escolha a atividade</option>
          {SECTORS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <FieldError id="sector-error" messages={fe.sector} />
      </div>

      <fieldset>
        <legend className="block text-sm font-medium text-n1">O que você precisa avaliar?</legend>
        <p className="mt-1 text-xs text-muted">A LGPD vale para toda empresa. Já marcamos o que costuma valer para a sua atividade; ajuste se precisar.</p>
        <div className="mt-2 space-y-2">
          {FRAMEWORKS.map((f) => {
            const base = f.id === "lgpd";
            return (
              <label key={f.id} className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm has-[:checked]:border-teal-strong has-[:checked]:bg-ice/50">
                <input type="checkbox" name={base ? undefined : "frameworks"} value={f.id} checked={base || picked.includes(f.id)} disabled={base} onChange={() => toggle(f.id)} className="mt-0.5 h-5 w-5 shrink-0 accent-teal-strong" />
                {base && <input type="hidden" name="frameworks" value="lgpd" />}
                <span>
                  <span className="block font-semibold text-n1">{f.label}</span>
                  <span className="block text-xs text-muted">{f.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <label className="flex items-start gap-3 text-sm text-ink">
          <input
            type="checkbox"
            name="acceptTerms"
            className="mt-0.5 h-5 w-5 shrink-0 accent-teal-strong"
            required
            aria-invalid={fe.acceptTerms ? true : undefined}
            aria-describedby={fe.acceptTerms ? "terms-error" : undefined}
          />
          <span>
            Li e aceito os <Link href="/termos" target="_blank" className="text-teal-strong underline">Termos de uso</Link> e o{" "}
            <Link href="/privacidade" target="_blank" className="text-teal-strong underline">Aviso de privacidade</Link>, e autorizo
            a DataDops a fazer consultas públicas (DNS, certificado e cabeçalhos do site) no domínio informado.
          </span>
        </label>
        <FieldError id="terms-error" messages={fe.acceptTerms} />
      </div>

      {partnerName && (
        <div className="rounded-lg bg-ice/60 p-4">
          <label className="flex items-start gap-3 text-sm text-ink">
            <input type="checkbox" name="sharePartner" className="mt-1 h-4 w-4 accent-teal-strong" />
            <span>
              Você chegou por indicação de <b>{partnerName}</b>. Autorizo a {partnerName} a ver a nota, o resultado dos controles e as
              provas que eu enviar (não vê senhas, nem lista de funcionários). Posso retirar a autorização a qualquer momento, no painel.
            </span>
          </label>
          <p className="mt-2 text-xs text-muted">Opcional. Sem marcar, a corretora só sabe que você começou o diagnóstico.</p>
        </div>
      )}

      <TurnstileWidget key={String(pending)} /> {/* o token vale uma vez: cada envio pede um novo */}

      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}

      <button type="submit" disabled={pending} className="btn-primary w-full text-base">
        {pending ? "Cadastrando..." : "Começar diagnóstico"}
      </button>
    </form>
  );
}
