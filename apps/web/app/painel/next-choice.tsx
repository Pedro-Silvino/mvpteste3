"use client";

import Link from "next/link";
import { useState } from "react";

export type NextGap = { id: string; name: string; why: string };
type Option = "resolver" | "profissional" | "depois";

// Próximos passos como uma escolha: a pessoa decide como quer seguir e só vê o que faz sentido para essa decisão.
// Sem plano pago, a lista de lacunas não é enviada ao navegador (é conteúdo dos planos pagos); só a explicação.
export function NextChoice({ guided, gaps, plansHref, priceLine = "" }: { guided: boolean; gaps: NextGap[]; plansHref: string; priceLine?: string }) {
  const [choice, setChoice] = useState<Option>("resolver");
  const options: { id: Option; title: string; text: string }[] = [
    { id: "resolver", title: "Resolver agora com o Sentinela", text: "Passo a passo, dentro da plataforma." },
    { id: "profissional", title: "Quero um profissional", text: "A equipe DataDops conduz com você." },
    { id: "depois", title: "Ver com calma depois", text: "Baixe o PDF: no plano gratuito, ele não fica guardado para sempre." },
  ];
  return (
    <div>
      <div role="radiogroup" aria-label="Como você quer seguir" className="grid gap-3 md:grid-cols-3">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={choice === o.id}
            onClick={() => setChoice(o.id)}
            className={`rounded-xl border p-4 text-left transition ${choice === o.id ? "border-teal-strong bg-ice/50" : "border-line hover:border-teal-strong"}`}
          >
            <span className="block font-semibold text-n1">{o.title}</span>
            <span className="block text-sm text-muted">{o.text}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 rounded-xl bg-surface p-4" aria-live="polite">
        {choice === "resolver" && guided && (
          <>
            {gaps.length === 0 ? (
              <p className="text-sm text-n1">Nenhuma lacuna aberta nas respostas. Guarde as provas para manter tudo comprovado.</p>
            ) : (
              <>
                <p className="text-sm text-muted">Comece por aqui, do mais importante ao menos:</p>
                <ul className="mt-3 space-y-3">
                  {gaps.map((g) => (
                    <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-white p-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-n1">
                          {g.id} · {g.name}
                        </p>
                        <p className="text-sm text-muted">{g.why}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link href={`/painel/riscos#${g.id}`} className="btn-primary">
                          Resolver agora
                        </Link>
                        <Link href="/painel/evidencias" className="btn-secondary">
                          Já resolvi: enviar prova
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm">
                  <Link href="/painel/riscos" className="link">
                    Ver todas as lacunas
                  </Link>
                </p>
              </>
            )}
          </>
        )}
        {choice === "resolver" && !guided && (
          <div>
            <p className="text-sm text-n1">
              <b>Assim que você escolher um plano pago</b>, o Sentinela mostra, uma a uma, as lacunas da sua empresa e o <b>passo a passo para conduzir a adequação por dentro da plataforma</b>: o que
              fazer, quem faz, os documentos para gerar e onde guardar as provas.
            </p>
            {priceLine && <p className="mt-2 text-sm font-semibold text-n1">{priceLine}</p>}
            <Link href={plansHref} className="btn-primary mt-3">
              Resolver agora: escolher um plano
            </Link>
          </div>
        )}
        {choice === "profissional" && (
          <div>
            <p className="text-sm text-n1">Um profissional da DataDops analisa a sua empresa e conduz a adequação junto com você. É uma proposta sob medida.</p>
            <Link href={plansHref} className="btn-primary mt-3">
              Pedir proposta
            </Link>
          </div>
        )}
        {choice === "depois" && (
          <div>
            <p className="text-sm text-n1">Sem pressa. No plano gratuito o diagnóstico fica guardado por tempo limitado, então baixe o PDF para ficar com uma cópia.</p>
            <Link href="/painel/relatorio" className="btn-secondary mt-3">
              Abrir o relatório
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
