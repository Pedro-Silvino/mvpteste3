import Link from "next/link";
import { PLANS } from "@/lib/plans";
import { annualSavings, effectivePrices, formatBRL, type PriceRow, priceFor } from "@/lib/pricing";

// Peças das páginas públicas (início e portas de entrada), no estilo do site DataDops.

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-white/80 backdrop-blur">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-6 py-4">
        <p className="font-display text-lg font-extrabold tracking-wide text-n1">
          SENTINELA <span className="ml-1 text-xs font-semibold text-teal-strong">by DataDops</span>
        </p>
        <Link href="/entrar" className="btn-secondary tap">
          Entrar
        </Link>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-auto w-full max-w-5xl px-6 pb-10 pt-8 text-xs text-muted">
      <p>
        A DataDops não é corretora nem seguradora. O diagnóstico é um retrato do ambiente na data da coleta e não substitui análise jurídica nem garante aceitação ou indenização por seguradora.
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
  );
}

function PriceLine({ label, price, suffix }: { label?: string; price: string; suffix?: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      {label && <span className="text-sm text-muted">{label}</span>}
      <span className="font-display text-2xl font-extrabold text-n1">{price}</span>
      {suffix && <span className="text-sm text-muted">{suffix}</span>}
    </p>
  );
}

// Valores de lançamento (D48, hipótese em validação). O que é cobrado de verdade vem de public.plan_prices.
export function PricingStrip({ prices }: { prices: PriceRow[] }) {
  const list = effectivePrices(prices);
  const get = (plan: "core" | "pro", tier: "simples" | "medio_p" | "medio_m", period: "mensal" | "anual") => priceFor(list, plan, tier, period)?.price_cents ?? null;
  const simples = { m: get("core", "simples", "mensal"), a: get("core", "simples", "anual") };
  const medioP = get("pro", "medio_p", "mensal");
  const medioM = get("pro", "medio_m", "mensal");
  const byId = Object.fromEntries(PLANS.map((p) => [p.id, p]));
  const savings = simples.m && simples.a ? annualSavings(simples.m, simples.a) : 0;

  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col rounded-2xl border border-line bg-white p-5">
          <p className="eyebrow">Grátis</p>
          <PriceLine price="R$ 0" />
          <p className="mt-2 text-sm text-muted">{byId.express.forWho}.</p>
          <ul className="mt-3 space-y-1 text-sm text-n1">
            {byId.express.includes.slice(0, 3).map((t) => (
              <li key={t}>✓ {t}</li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col rounded-2xl border border-line bg-white p-5">
          <p className="eyebrow">Simples</p>
          {simples.m ? <PriceLine price={formatBRL(simples.m)} suffix="/mês" /> : <p className="mt-1 font-semibold text-n1">Proposta sob medida</p>}
          {simples.a && savings > 0 && <p className="text-xs text-muted">ou {formatBRL(simples.a)}/ano (2 meses grátis)</p>}
          <p className="mt-2 text-sm text-muted">{byId.core.forWho}.</p>
          <ul className="mt-3 space-y-1 text-sm text-n1">
            {byId.core.includes.slice(1, 4).map((t) => (
              <li key={t}>✓ {t}</li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col rounded-2xl border-2 border-teal-strong bg-white p-5">
          <p className="eyebrow">Médio · guiado</p>
          {medioP && medioM ? (
            <div className="mt-1 space-y-0.5">
              <PriceLine label="Até 20 pessoas" price={formatBRL(medioP)} suffix="/mês" />
              <PriceLine label="21 a 100 pessoas" price={formatBRL(medioM)} suffix="/mês" />
              <p className="text-xs text-muted">Acima de 100 pessoas: sob consulta.</p>
            </div>
          ) : (
            <p className="mt-1 font-semibold text-n1">Proposta sob medida</p>
          )}
          <p className="mt-2 text-sm text-muted">{byId.pro.forWho}.</p>
          <ul className="mt-3 space-y-1 text-sm text-n1">
            {byId.pro.includes.slice(1, 5).map((t) => (
              <li key={t}>✓ {t}</li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col rounded-2xl border border-dashed border-line bg-surface p-5">
          <p className="eyebrow !text-muted">PRO · em breve</p>
          <p className="mt-1 font-semibold text-n1">Sem preço ainda</p>
          <p className="mt-2 text-sm text-muted">{byId.scale.forWho}.</p>
          <ul className="mt-3 space-y-1 text-sm text-muted">
            {byId.scale.includes.slice(1).map((t) => (
              <li key={t}>· {t}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-4 text-sm text-muted">
        <b className="text-n1">Auditoria com um profissional da DataDops:</b> proposta sob medida. Os valores acima são de lançamento e podem ser ajustados; você vê o valor final antes de contratar, dentro do painel.
      </p>
    </div>
  );
}
