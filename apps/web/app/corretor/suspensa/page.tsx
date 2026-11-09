export const metadata = { title: "Acesso pausado — Sentinela" };

export default function SuspensaPage() {
  return (
    <main id="conteudo" className="flex flex-1 items-center justify-center bg-ice px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-n1">Acesso pausado</h1>
        <p className="mt-2 text-muted">
          A equipe DataDops pausou o painel e o link de indicação desta conta. Fale com a equipe para entender o motivo e liberar de novo.
        </p>
      </div>
    </main>
  );
}
