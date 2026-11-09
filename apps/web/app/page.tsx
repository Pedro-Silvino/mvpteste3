import Link from "next/link";
import { PLANS } from "@/lib/plans";

const STEPS = [
  ["Responda 12 perguntas", "Em linguagem de dono, sem jargão. Leva cerca de 15 minutos."],
  ["Receba a sua nota", "Juntamos as respostas com checagens públicas do seu site e do seu e-mail."],
  ["Resolva e comprove", "Veja o que fazer primeiro e, se quiser, guarde as provas com data e código de verificação."],
] as const;

const PARTNER_POINTS = [
  "Um link de indicação só seu: o cliente faz o diagnóstico já ligado à sua carteira.",
  "Painel “Meus clientes”, com quem precisa de atenção em primeiro lugar.",
  "O cliente decide o que compartilha com você e pode retirar a autorização quando quiser.",
] as const;

export default function Home() {
  return (
    <main id="conteudo" className="flex flex-1 flex-col bg-n1 text-white">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-5">
        <p className="font-display text-lg font-extrabold tracking-wide">
          SENTINELA <span className="ml-1 text-xs font-semibold text-sky">by DataDops</span>
        </p>
        <Link href="/entrar" className="tap rounded-lg border border-white/30 px-4 text-sm font-semibold hover:bg-white/10">
          Entrar
        </Link>
      </header>

      <section className="mx-auto w-full max-w-5xl px-6 pb-10 pt-8 sm:pt-14">
        <h1 className="max-w-3xl text-4xl font-bold leading-tight sm:text-5xl">Descubra em 15 minutos como está a segurança da sua empresa.</h1>
        <p className="mt-5 max-w-2xl text-lg text-ice">
          Perguntas em linguagem simples e uma checagem automática do seu site e do seu e-mail. Você recebe uma nota de maturidade e vê a quais tipos de
          ataque a empresa está exposta.
        </p>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="flex flex-col rounded-3xl bg-white p-7 text-n1 shadow-lg shadow-black/20">
            <p className="text-xs font-semibold uppercase tracking-widest text-teal-strong">Para empresas</p>
            <h2 className="mt-2 text-2xl font-bold">Quero saber como está a minha empresa</h2>
            <p className="mt-2 text-muted">Diagnóstico gratuito, sem cartão. Depois você escolhe seguir sozinho, com a plataforma guiada ou com um profissional.</p>
            <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-6">
              <Link href="/comecar" className="btn-primary px-6 text-base">
                Fazer o diagnóstico gratuito
              </Link>
              <Link href="/entrar" className="link tap text-sm">
                Já tenho conta
              </Link>
            </div>
          </div>

          <div className="flex flex-col rounded-3xl border border-white/20 bg-n3 p-7">
            <p className="text-xs font-semibold uppercase tracking-widest text-sky">Para corretores e MSPs</p>
            <h2 className="mt-2 text-2xl font-bold">Quero acompanhar os meus clientes</h2>
            <ul className="mt-3 space-y-2 text-sm text-ice">
              {PARTNER_POINTS.map((t) => (
                <li key={t} className="flex gap-2">
                  <span aria-hidden className="text-sky">
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-auto flex flex-wrap items-center gap-x-5 gap-y-3 pt-6">
              <Link href="/corretor/cadastro" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-sky px-6 text-base font-semibold text-n1 transition hover:bg-ice">
                Cadastrar minha carteira
              </Link>
              <Link href="/corretores" className="tap font-semibold text-sky hover:underline">
                Saiba mais
              </Link>
              <Link href="/entrar?next=/corretor" className="tap text-sm text-ice hover:underline">
                Já tenho acesso
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 py-10">
        <h2 className="text-2xl font-bold">Como funciona</h2>
        <ol className="mt-5 grid gap-5 sm:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-2xl bg-white/5 p-5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-sm font-bold text-sky">{i + 1}</span>
              <p className="mt-3 font-semibold">{title}</p>
              <p className="mt-1 text-sm text-ice">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 py-10">
        <h2 className="text-2xl font-bold">Planos</h2>
        <p className="mt-1 text-sm text-ice">Veja os valores e contrate dentro do painel, logo depois do diagnóstico gratuito.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((p) => (
            <div key={p.id} className={`rounded-2xl p-5 ${p.comingSoon ? "bg-white/5 opacity-80" : "bg-white/10"}`}>
              <p className="flex items-center gap-2 font-semibold">
                {p.name}
                {p.comingSoon && <span className="rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold text-sky">Em breve</span>}
              </p>
              <p className="mt-1 text-sm text-ice">{p.forWho}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mx-auto mt-auto w-full max-w-5xl px-6 pb-10 pt-6 text-xs text-ice/70">
        <p>
          A DataDops não é corretora nem seguradora. O diagnóstico é um retrato do ambiente na data da coleta e não substitui análise jurídica nem garante
          aceitação ou indenização por seguradora.
        </p>
        <p className="mt-2 space-x-4">
          <Link href="/termos" className="tap hover:underline">
            Termos
          </Link>
          <Link href="/privacidade" className="tap hover:underline">
            Privacidade
          </Link>
        </p>
      </footer>
    </main>
  );
}
