import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { normalizePartnerCode, PARTNER_COOKIE } from "@/lib/partner";
import { PLANS } from "@/lib/plans";
import { resolveProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";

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
  let brand: string | null = null;
  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("partner_brand_by_code", { p_code: code });
    brand = error ? null : data;
  }
  const plan = PLANS.find((p) => p.id === profile.highlightedPlan);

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
      <section className="mx-auto w-full max-w-3xl px-6 pb-10 pt-8 sm:pt-14">
        <p className="text-sm font-semibold uppercase tracking-widest text-sky">{profile.label}</p>
        {brand && <p className="mt-2 text-sm text-ice">Indicado por {brand}. O serviço é prestado pelo Sentinela, da DataDops.</p>}
        <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">{profile.title}</h1>
        <p className="mt-5 text-lg text-ice">{profile.intro}</p>
        <ul className="mt-6 space-y-2 text-ice">
          {profile.bullets.map((t) => (
            <li key={t} className="flex gap-2">
              <span aria-hidden className="text-sky">
                ✓
              </span>
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
          <Link href={profile.cta.href} className="btn-primary px-6 text-base hover:bg-sky hover:text-n1">
            {profile.cta.label}
          </Link>
          <Link href="/entrar" className="tap text-sm text-ice hover:underline">
            Já tenho conta
          </Link>
        </div>
      </section>
      <section className="mx-auto w-full max-w-3xl px-6 py-8">
        <h2 className="text-2xl font-bold">Como funciona</h2>
        <ol className="mt-5 grid gap-5 sm:grid-cols-3">
          {profile.tutorial.map((s, i) => (
            <li key={s.title} className="rounded-2xl bg-white/5 p-5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-sm font-bold text-sky">{i + 1}</span>
              <p className="mt-3 font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-ice">{s.text}</p>
            </li>
          ))}
        </ol>
        {plan && (
          <p className="mt-8 text-sm text-ice">
            Plano em destaque para este perfil: <span className="font-semibold text-white">{plan.name}</span>. {plan.forWho}.
          </p>
        )}
      </section>
      <footer className="mx-auto mt-auto w-full max-w-3xl px-6 pb-10 pt-6 text-xs text-ice/70">
        <p>
          A DataDops não é corretora nem seguradora. O diagnóstico é um retrato do ambiente na data da coleta e não substitui análise jurídica nem garante
          aceitação ou indenização por seguradora.
        </p>
      </footer>
    </main>
  );
}
