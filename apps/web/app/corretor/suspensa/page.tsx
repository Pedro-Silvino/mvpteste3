export const metadata = { title: "Cadastro em análise — Sentinela" };

export default function SuspensaPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-ice px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-bold text-n1">Cadastro em análise</h1>
        <p className="mt-2 text-muted">A equipe DataDops confere o seu cadastro e libera o painel e o seu link de indicação. Você recebe a resposta pelo e-mail da conta. Se o painel já estava liberado, o acesso foi pausado: fale com a equipe.</p>
      </div>
    </main>
  );
}
