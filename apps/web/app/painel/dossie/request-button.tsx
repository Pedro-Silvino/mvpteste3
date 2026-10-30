"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { requestDossier } from "./actions";

export function RequestButton({ busy }: { busy: boolean }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function go() {
    setSending(true);
    setError("");
    const r = await requestDossier();
    setSending(false);
    if (!r.ok) return setError(r.error);
    router.refresh();
  }

  return (
    <div>
      <button type="button" onClick={go} disabled={sending || busy} className="btn-primary px-6">
        {busy ? "Gerando o dossiê…" : sending ? "Pedindo…" : "Gerar dossiê agora"}
      </button>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}
