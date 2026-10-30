"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatCnpj } from "@/lib/cnpj";
import { CRITICALITY, CRITICALITY_LABEL } from "@/lib/vendor";
import { addVendor } from "./actions";

export function VendorForm() {
  const router = useRouter();
  const [cnpj, setCnpj] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "ok" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(formData: FormData) {
    setState("sending");
    setMessage("");
    const r = await addVendor(formData);
    if (!r.ok) {
      setState("error");
      return setMessage(r.error);
    }
    setState("ok");
    setMessage("Fornecedor cadastrado. Agora gere o convite na lista abaixo.");
    setCnpj("");
    (document.getElementById("vendor-form") as HTMLFormElement | null)?.reset();
    router.refresh();
  }

  return (
    <form id="vendor-form" action={submit} className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <label htmlFor="v-name" className="block text-sm font-semibold text-n1">Razão social</label>
        <input id="v-name" name="name" required minLength={2} maxLength={160} className="field text-sm" />
      </div>
      <div>
        <label htmlFor="v-cnpj" className="block text-sm font-semibold text-n1">CNPJ</label>
        <input id="v-cnpj" name="cnpj" required inputMode="numeric" value={cnpj} onChange={(e) => setCnpj(formatCnpj(e.target.value))} className="field text-sm" placeholder="00.000.000/0000-00" />
      </div>
      <div>
        <label htmlFor="v-email" className="block text-sm font-semibold text-n1">E-mail do contato</label>
        <input id="v-email" name="email" type="email" required maxLength={254} className="field text-sm" />
      </div>
      <div>
        <label htmlFor="v-domain" className="block text-sm font-semibold text-n1">Site do fornecedor</label>
        <input id="v-domain" name="domain" required maxLength={253} className="field text-sm" placeholder="fornecedor.com.br" />
        <p className="mt-1 text-xs text-muted">Usado na checagem pública do e-mail e do site dele.</p>
      </div>
      <div>
        <label htmlFor="v-crit" className="block text-sm font-semibold text-n1">O quanto a empresa depende dele?</label>
        <select id="v-crit" name="criticality" defaultValue="media" className="field text-sm">
          {CRITICALITY.map((c) => (
            <option key={c} value={c}>{CRITICALITY_LABEL[c]}</option>
          ))}
        </select>
      </div>
      <div className="sm:col-span-2">
        <button type="submit" disabled={state === "sending"} className="btn-primary px-6">
          {state === "sending" ? "Cadastrando…" : "Cadastrar fornecedor"}
        </button>
        {message && (
          <p role={state === "error" ? "alert" : "status"} className={`mt-3 rounded-lg px-4 py-3 text-sm ${state === "error" ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}>
            {message}
          </p>
        )}
      </div>
    </form>
  );
}
