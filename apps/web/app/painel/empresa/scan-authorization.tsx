"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card } from "../ui";
import { signActiveScan } from "./scan-actions";

export function ScanAuthorizationCard({ signedAt, domain }: { signedAt: string | null; domain: string }) {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function sign() {
    setBusy(true);
    setError("");
    const r = await signActiveScan(accepted);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <Card className="max-w-2xl">
      <h2 className="text-lg font-bold text-n1">Verificação de portas abertas</h2>
      <p className="mt-1 text-sm text-muted">
        Confere se acesso remoto (RDP, SSH e compartilhamento de arquivos) está exposto na internet em {domain}. A verificação só tenta abrir a conexão e fecha em seguida: não envia nem lê dados. Se achar algo aberto, avisamos no painel e nos destinos de aviso cadastrados.
      </p>
      {signedAt ? (
        <p className="mt-3 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">Autorizada em {signedAt}. A autorização vale por 12 meses.</p>
      ) : (
        <div className="mt-4 space-y-3">
          <label className="flex items-start gap-3 text-sm text-n1">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1" />
            <span>Autorizo a DataDops a verificar as portas 22, 445 e 3389 do domínio {domain}, que é da minha empresa ou sobre o qual tenho autorização.</span>
          </label>
          <button type="button" onClick={sign} disabled={busy || !accepted} className="btn-primary px-6">{busy ? "Registrando…" : "Autorizar a verificação"}</button>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        </div>
      )}
    </Card>
  );
}
