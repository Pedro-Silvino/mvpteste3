"use client";

import { useActionState } from "react";
import { FRAMEWORKS, type FrameworkId } from "@/lib/frameworks";
import { type FrameworksState, saveFrameworksAction } from "./frameworks-actions";

// "O que você precisa resolver agora?": a LGPD já vem marcada e não sai; a pessoa marca o que mais se aplica ao caso dela.
// As portas verticais futuras só entram com estas mesmas caixas já marcadas por regra.
export function FrameworkPicker({ orgId, selected, canEdit }: { orgId: string; selected: FrameworkId[]; canEdit: boolean }) {
  const [state, action, pending] = useActionState<FrameworksState, FormData>(saveFrameworksAction.bind(null, orgId), {});
  return (
    <form action={action}>
      <fieldset disabled={!canEdit || pending} className="grid gap-3 md:grid-cols-3">
        <legend className="sr-only">Frameworks da avaliação</legend>
        {FRAMEWORKS.map((f) => {
          const base = f.id === "lgpd";
          return (
            <label key={f.id} className="flex cursor-pointer gap-3 rounded-xl border border-line p-4 has-[:checked]:border-teal-strong has-[:checked]:bg-ice/50">
              <input type="checkbox" name="frameworks" value={f.id} defaultChecked={base || selected.includes(f.id)} disabled={base} className="mt-1 h-4 w-4 accent-[var(--teal-strong)]" />
              {base && <input type="hidden" name="frameworks" value="lgpd" />}
              <span>
                <span className="block font-semibold text-n1">
                  {f.label}
                  {base && <span className="chip tone-info ml-2 !py-0">Base de todos</span>}
                </span>
                <span className="block text-sm text-muted">{f.hint}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!canEdit || pending} className="btn-primary">
          {pending ? "Salvando…" : "Salvar escolha"}
        </button>
        {!canEdit && <p className="text-sm text-muted">Só o dono ou a TI da empresa muda esta escolha.</p>}
        {state.ok && (
          <p role="status" className="text-sm font-semibold text-green-800">
            Escolha salva. A análise abaixo já considera o que você marcou.
          </p>
        )}
        {state.error && (
          <p role="alert" className="text-sm text-red-700">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}
