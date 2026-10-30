"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "@/app/_components/copy-button";
import { inviteVendor } from "./actions";

export function InviteButton({ vendorId, vendorName }: { vendorId: string; vendorName: string }) {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    setError("");
    const r = await inviteVendor(vendorId);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setLink(r.link);
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={generate} disabled={busy} aria-label={`Gerar convite para ${vendorName}`} className="btn-secondary px-4 text-xs">
        {busy ? "Gerando…" : "Gerar convite"}
      </button>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {link && (
        <div className="rounded-lg bg-ice/60 p-3">
          <p className="break-all font-mono text-xs text-n1">{link}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <CopyButton text={link} label="Copiar link" className="btn-primary text-xs" />
            <p className="text-xs text-muted">Este link aparece só agora e vale por 30 dias. Gerar outro cancela o anterior.</p>
          </div>
        </div>
      )}
    </div>
  );
}
