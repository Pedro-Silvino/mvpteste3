"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatBRL } from "@/lib/pricing";
import { paymentStatus, type PixStart, startPixPlanCheckout, startPixReportCheckout } from "./billing-actions";

type Props =
  | { mode: "plano"; orgId: string; plan: "core" | "pro"; tier: "simples" | "medio_p" | "medio_m"; acceptTerms: boolean; label?: string }
  | { mode: "relatorio"; orgId: string; label?: string };

// Pix (anual e compras avulsas): mostra o QR Code e o "copia e cola" e espera o webhook confirmar.
export function PixCheckout(props: Props) {
  const router = useRouter();
  const [charge, setCharge] = useState<Extract<PixStart, { ok: true }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);

  async function open() {
    setBusy(true);
    setError(null);
    const r =
      props.mode === "plano"
        ? await startPixPlanCheckout({ orgId: props.orgId, plan: props.plan, tier: props.tier, acceptTerms: props.acceptTerms })
        : await startPixReportCheckout({ orgId: props.orgId });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setCharge(r);
  }

  const paymentId = charge?.paymentId;
  useEffect(() => {
    if (!paymentId || paid) return;
    const timer = setInterval(async () => {
      if ((await paymentStatus(paymentId)) === "paga") {
        clearInterval(timer);
        setPaid(true);
        router.refresh();
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [paymentId, paid, router]);

  async function copy() {
    if (!charge) return;
    try {
      await navigator.clipboard.writeText(charge.copyPaste);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  if (paid)
    return (
      <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900">
        {props.mode === "plano" ? "Pix confirmado. O seu plano já está liberado por 12 meses." : "Pix confirmado. O relatório completo já está liberado para baixar."}
      </p>
    );

  if (charge)
    return (
      <div className="space-y-3 rounded-xl border border-line bg-white p-4">
        <p className="text-sm font-semibold text-n1">Pague {formatBRL(charge.amountCents)} por Pix</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- QR Code em base64, sem URL para otimizar */}
        <img src={`data:image/png;base64,${charge.qrImageBase64}`} alt="QR Code do Pix" width={192} height={192} className="mx-auto h-48 w-48" />
        <div>
          <label htmlFor="pix-code" className="block text-xs font-semibold text-muted">
            Ou copie o código (Pix copia e cola)
          </label>
          <div className="mt-1 flex gap-2">
            <input id="pix-code" readOnly value={charge.copyPaste} className="field mt-0 min-w-0 flex-1 font-mono text-xs" />
            <button type="button" onClick={copy} className="btn-secondary">
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
        </div>
        <p role="status" className="text-xs text-muted">
          Aguardando o pagamento. Esta tela atualiza sozinha quando o Pix for confirmado (costuma levar alguns segundos).
        </p>
      </div>
    );

  return (
    <div>
      <button type="button" onClick={open} disabled={busy || (props.mode === "plano" && !props.acceptTerms)} className="btn-primary w-full">
        {busy ? "Gerando o Pix…" : (props.label ?? "Pagar com Pix")}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
