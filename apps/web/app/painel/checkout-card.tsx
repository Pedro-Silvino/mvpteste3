"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { paymentStatus, startCardCheckout } from "./billing-actions";

// Mensalidade no cartão: o cartão é digitado na página segura do Asaas (abre em outra aba), nunca no nosso site.
// Esta tela fica esperando o webhook confirmar e libera o plano sozinha.
export function CardCheckout({ orgId, plan, tier, acceptTerms }: { orgId: string; plan: "core" | "pro"; tier: "simples" | "medio_p" | "medio_m"; acceptTerms: boolean }) {
  const router = useRouter();
  const [session, setSession] = useState<{ paymentId: string; invoiceUrl: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState(false);

  async function open() {
    setBusy(true);
    setError(null);
    const r = await startCardCheckout({ orgId, plan, tier, acceptTerms });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setSession({ paymentId: r.paymentId, invoiceUrl: r.invoiceUrl });
  }

  const paymentId = session?.paymentId;
  useEffect(() => {
    if (!paymentId || paid) return;
    const timer = setInterval(async () => {
      if ((await paymentStatus(paymentId)) === "paga") {
        clearInterval(timer);
        setPaid(true);
        router.refresh();
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [paymentId, paid, router]);

  if (paid)
    return (
      <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900">
        Pagamento confirmado. O seu plano já está liberado.
      </p>
    );
  if (session)
    return (
      <div className="space-y-2">
        <a href={session.invoiceUrl} target="_blank" rel="noopener noreferrer" className="btn-primary w-full">
          Abrir pagamento seguro
        </a>
        <p role="status" className="text-xs text-muted">
          O cartão é digitado na página do Asaas. Depois de pagar, volte para esta aba: o plano é liberado sozinho. Cobrança mensal recorrente.
        </p>
      </div>
    );
  return (
    <div>
      <button type="button" onClick={open} disabled={!acceptTerms || busy} className="btn-primary w-full">
        {busy ? "Preparando o pagamento…" : "Pagar com cartão"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
