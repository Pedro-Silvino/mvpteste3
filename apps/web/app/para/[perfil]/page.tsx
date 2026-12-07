import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { normalizePartnerCode, PARTNER_COOKIE } from "@/lib/partner";
import { NEEDS } from "@/lib/journey";
import { PLANS } from "@/lib/plans";
import { loadPrices } from "@/lib/pricing-data";
import { resolveProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";
import { PricingStrip, SiteFooter, SiteHeader } from "../../_components/marketing";

export async function generateMetadata({ params }: { params: Promise<{ perfil: string }> }) {
  const profile = resolveProfile((await params).perfil);
  return { title: profile ? `${profile.label} — Sentinela` : "Sentinela" };
}

// Entry page by destination (D49). Unknown profile => the current home page.
export default async function ProfilePage({ params }: { params: Promise<{ perfil: string }> }) {
  const profile = resolveProfile((await params).perfil);
  if (!profile) redirect("/");

  // The partner brand shows only when the partner's authorization is registered (the database decides).
  const code = normalizePartnerCode((await cookies()).get(PARTNER_COOKIE)?.value);
  const supabase = await createClient();
  let brand: string | null = null;
  if (code) {
    const { data, error } = await supabase.rpc("partner_brand_by_code", { p_code: code });
    brand = error ? null : data;
  }
  const prices = await loadPrices(supabase);
  const plan = PLANS.find((p) => p.id === profile.highlightedPlan);

  return (
    <main id="conteudo" className="flex flex-1 flex-col bg-surface text-n1">
      <SiteHeader />
      <section className="mx-auto w-full max-w-3xl px-6 pb-8 pt-10 sm:pt-14">
        <p className="eyebrow">{`${profile.isPartner ? "Para quem atende clientes" : "Para a sua empresa"} // ${profile.label}`}</p>
        {brand && <p className="mt-2 text-sm text-muted">Indicado por {brand}. O serviço é prestado pelo Sentinela, da DataDops.</p>}
        <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">{profile.title}</h1>
        <p className="mt-5 text-lg text-muted">{profile.intro}</p>
        <ul className="mt-6 space-y-2">
          {profile.bullets.map((t) => (
            <li key={t} className="flex gap-2">
              <span aria-hidden className="text-teal-strong">
                ✓
              </span>
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link href={profile.cta.href} className="btn-primary px-6 text-base">
            {profile.cta.label}
          </Link>
          <Link href="/entrar" className="link tap text-sm">
            Já tenho conta
          </Link>
          <Link href="/" className="tap text-sm text-muted hover:underline">
            Não é o meu caso
          </Link>
        </div>
      </section>

      {!profile.isPartner && (
        <section className="mx-auto w-full max-w-3xl px-6 py-6">
          <p className="eyebrow">01 // O que o seu painel vai organizar</p>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {profile.needs.map((id) => (
              <li key={id} className="rounded-2xl border border-line bg-white p-5">
                <p className="eyebrow !text-muted">{NEEDS[id].tag}</p>
                <p className="mt-1 font-semibold">{NEEDS[id].label}</p>
                <p className="mt-1 text-sm text-muted">{NEEDS[id].why}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mx-auto w-full max-w-3xl px-6 py-6">
        <p className="eyebrow">{`${profile.isPartner ? "01" : "02"} // Como funciona`}</p>
        <ol className="mt-4 grid gap-5 sm:grid-cols-3">
          {profile.tutorial.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-line bg-white p-5">
              <span className="eyebrow">{String(i + 1).padStart(2, "0")}</span>
              <p className="mt-2 font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
        {plan && (
          <p className="mt-6 text-sm text-muted">
            Plano em destaque para este perfil: <span className="font-semibold text-n1">{plan.name}</span>. {plan.forWho}.
          </p>
        )}
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 py-6">
        <p className="eyebrow">{`${profile.isPartner ? "02" : "03"} // Planos e valores`}</p>
        <div className="mt-4">
          <PricingStrip prices={prices} />
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
