import { notFound } from "next/navigation";
import { z } from "zod";
import { StopForm } from "./form";

export const metadata = { title: "Parar de receber — Sentinela", robots: { index: false } };

// Link at the bottom of every monitoring e-mail. GET only shows a button (mail scanners that open links change nothing).
export default async function StopPage({ params }: { params: Promise<{ client: string; sig: string }> }) {
  const { client, sig } = await params;
  if (!z.uuid().safeParse(client).success || !/^[0-9a-f]{64}$/.test(sig)) notFound();
  return (
    <main id="conteudo" className="flex flex-1 items-center justify-center bg-ice px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 shadow-sm">
        <h1 className="text-2xl font-bold text-n1">Parar de receber os e-mails</h1>
        <p className="mt-2 text-muted">
          Você está recebendo o relatório mensal do Sentinela (DataDops) porque a empresa que cuida da sua tecnologia ou do seu seguro ativou o monitoramento do
          seu domínio. Ao parar, o monitoramento é encerrado e o seu e-mail é apagado.
        </p>
        <div className="mt-6">
          <StopForm client={client} sig={sig} />
        </div>
      </div>
    </main>
  );
}
