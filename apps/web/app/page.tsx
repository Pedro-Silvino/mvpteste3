import Link from "next/link";
import { loadPrices } from "@/lib/pricing-data";
import { createClient } from "@/lib/supabase/server";
import { PricingStrip, SiteFooter, SiteHeader } from "./_components/marketing";

export const metadata = { title: "Sentinela — Segurança digital para quem decide" };

const STEPS = [
  ["Responda 12 perguntas", "Em linguagem de dono, sem jargão. Leva cerca de 15 minutos."],
  ["Receba a sua nota e o relatório", "Juntamos as respostas com checagens públicas do seu site e do seu e-mail."],
  ["Veja o que a sua empresa precisa", "LGPD para todos; ciberseguro e provimento do CNJ conforme o seu caso."],
] as const;

const COMPANY_DOORS = [
  { href: "/para/empresa", label: "Empresa", text: "Quero saber como está a minha empresa e a LGPD." },
  { href: "/para/cliente-corretor", label: "Indicado por corretor", text: "Vou responder ao questionário de ciberseguro." },
  { href: "/para/cartorio", label: "Cartório", text: "Preciso organizar LGPD e o provimento do CNJ." },
] as const;

const PARTNER_DOORS = [
  { href: "/para/corretor", label: "Corretor de seguros", text: "Ver quais clientes estão prontos para a cotação." },
  { href: "/para/msp", label: "MSP ou empresa de TI", text: "Transformar cada lacuna em serviço para a carteira." },
] as const;

export default async function Home() {
  const prices = await loadPrices(await createClient());

  return (
    <main id="conteudo" className="flex flex-1 flex-col bg-surface text-n1">
      <SiteHeader />

      <section className="mx-auto w-full max-w-5xl px-6 pb-8 pt-10 sm:pt-16">
        <p className="eyebrow">Segurança digital para quem decide</p>
        <h1 className="mt-3 max-w-3xl text-4xl font-bold leading-tight sm:text-5xl">
          Descubra o que um hacker enxerga da sua empresa. <em className="accent">Feche as portas antes dele.</em>
        </h1>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Perguntas em linguagem simples e uma checagem pública do seu site e do seu e-mail. Você recebe uma nota de maturidade, um relatório e o que fazer primeiro.
        </p>
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 pb-10" aria-labelledby="quem">
        <p className="eyebrow" id="quem">
          01 // Por onde começar?
        </p>
        <div className="mt-4 grid gap-5 md:grid-cols-2">
          <div className="flex flex-col rounded-2xl border-2 border-teal-strong bg-white p-6">
            <p className="eyebrow">Tenho uma empresa</p>
            <h2 className="mt-2 text-2xl font-bold">Quero o diagnóstico da minha empresa</h2>
            <p className="mt-2 text-sm text-muted">Gratuito, sem cartão. Escolha o seu caso para o painel já vir organizado para ele.</p>
            <ul className="mt-4 space-y-2">
              {COMPANY_DOORS.map((d) => (
                <li key={d.href}>
                  <Link href={d.href} className="group flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 transition hover:border-teal-strong hover:bg-ice/50">
                    <span>
                      <span className="block font-semibold text-n1">{d.label}</span>
                      <span className="block text-sm text-muted">{d.text}</span>
                    </span>
                    <span aria-hidden className="text-teal-strong transition group-hover:translate-x-0.5">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-auto pt-5 text-sm">
              <Link href="/entrar" className="link tap">
                Já tenho conta
              </Link>
            </p>
          </div>

          <div className="flex flex-col rounded-2xl bg-n3 p-6 text-white">
            <p className="eyebrow !text-sky">Atendo clientes</p>
            <h2 className="mt-2 text-2xl font-bold">Quero acompanhar a minha carteira</h2>
            <p className="mt-2 text-sm text-ice">Para quem indica ou cuida da segurança de várias empresas. Um painel, um link de indicação, e o cliente decide o que compartilha.</p>
            <ul className="mt-4 space-y-2">
              {PARTNER_DOORS.map((d) => (
                <li key={d.href}>
                  <Link href={d.href} className="group flex items-center justify-between gap-3 rounded-xl border border-white/25 px-4 py-3 transition hover:bg-white/10">
                    <span>
                      <span className="block font-semibold">{d.label}</span>
                      <span className="block text-sm text-ice">{d.text}</span>
                    </span>
                    <span aria-hidden className="text-sky transition group-hover:translate-x-0.5">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-auto flex flex-wrap gap-x-5 pt-5 text-sm">
              <Link href="/corretores" className="tap font-semibold text-sky hover:underline">
                Saiba mais
              </Link>
              <Link href="/entrar?next=/corretor" className="tap text-ice hover:underline">
                Já tenho acesso
              </Link>
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 py-8">
        <p className="eyebrow">02 // Como funciona</p>
        <ol className="mt-4 grid gap-5 sm:grid-cols-3">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="rounded-2xl border border-line bg-white p-5">
              <span className="eyebrow">{String(i + 1).padStart(2, "0")}</span>
              <p className="mt-2 font-semibold">{title}</p>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 py-8" aria-labelledby="planos">
        <p className="eyebrow" id="planos">
          03 // Planos e valores
        </p>
        <h2 className="mt-2 text-2xl font-bold">
          Comece de graça. <em className="accent">Contrate só se fizer sentido.</em>
        </h2>
        <div className="mt-5">
          <PricingStrip prices={prices} />
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
