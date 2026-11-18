"use client";

import { useActionState, useState } from "react";
import { submitManualSnapshotAction, type SnapshotState } from "./actions";

// Step 3: paste what the command copied. The browser paste button needs permission; the text box always works.
export function SnapshotForm({ orgId }: { orgId: string }) {
  const [state, action, pending] = useActionState<SnapshotState, FormData>(submitManualSnapshotAction.bind(null, orgId), {});
  const [text, setText] = useState("");
  const [pasteHint, setPasteHint] = useState("");

  async function pasteFromClipboard() {
    try {
      setText(await navigator.clipboard.readText());
      setPasteHint("");
    } catch {
      setPasteHint("O navegador não deixou colar sozinho. Clique na caixa e use Ctrl+V.");
    }
  }

  return (
    <form action={action} className="space-y-3">
      <label htmlFor="payload" className="block text-sm font-semibold text-n1">
        Cole aqui o que o comando copiou
      </label>
      <textarea
        id="payload"
        name="payload"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        maxLength={16384}
        spellCheck={false}
        autoComplete="off"
        placeholder="SENTINELA_B64:..."
        aria-describedby={state.error ? "payload-error" : undefined}
        aria-invalid={state.error ? true : undefined}
        className="field font-mono text-xs"
      />
      {pasteHint && <p className="text-xs text-muted">{pasteHint}</p>}
      {state.error && (
        <p id="payload-error" role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
          Evidência técnica recebida. Estamos recalculando a sua nota com ela.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={pasteFromClipboard} className="btn-secondary">
          Colar da área de transferência
        </button>
        <button type="submit" disabled={pending || text.trim() === ""} className="btn-primary px-6">
          {pending ? "Validando…" : "Validar Evidência Técnica"}
        </button>
      </div>
    </form>
  );
}
