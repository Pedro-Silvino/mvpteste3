// Shown while a page (or the dashboard layout, which also loads data) is still fetching.
// Lives at the app root so it also covers the wait inside /painel/layout.tsx.
export default function Loading() {
  return (
    <main id="conteudo" className="mx-auto w-full max-w-3xl px-4 py-10">
      <div role="status" aria-live="polite" aria-busy="true">
        <span className="sr-only">Carregando…</span>
        <div aria-hidden className="space-y-4 motion-safe:animate-pulse">
          <div className="h-8 w-2/3 rounded-lg bg-ice" />
          <div className="h-4 w-1/2 rounded bg-ice/70" />
          <div className="mt-6 h-40 rounded-2xl border border-line bg-white" />
          <div className="h-24 rounded-2xl border border-line bg-white" />
        </div>
      </div>
    </main>
  );
}
