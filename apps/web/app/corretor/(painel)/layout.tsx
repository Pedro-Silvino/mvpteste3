import Link from "next/link";
import type { ReactNode } from "react";
import { openOwnCompany } from "@/app/corretor/client-actions";
import { OnboardingTour } from "@/app/painel/onboarding-tour";
import { ProfileMenu } from "@/app/painel/profile-menu";
import { requirePartner } from "@/lib/partner-session";
import { PARTNER_TOUR_STEPS, partnerTourStorageKey } from "@/lib/tour";

export const metadata = { title: "Painel do corretor — Sentinela", robots: { index: false, follow: false } };

const LINKS = [
  { href: "/corretor", label: "Meus clientes" },
  { href: "/corretor/cliente/novo", label: "Diagnóstico para um cliente" },
] as const;

export default async function CorretorLayout({ children }: { children: ReactNode }) {
  const { overview } = await requirePartner();
  const kind = overview.partner.kind === "msp" ? "MSP" : "Corretor";
  return (
    <div className="flex flex-1 flex-col bg-surface">
      <OnboardingTour storageKey={partnerTourStorageKey(overview.partner.code)} steps={PARTNER_TOUR_STEPS} />
      <header className="bg-n1 text-white">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <Link href="/corretor" className="block">
            <p className="font-display text-lg font-extrabold tracking-wide">SENTINELA</p>
            <p className="text-xs text-sky">Painel do {kind.toLowerCase()} · {overview.partner.name}</p>
          </Link>
          <div className="w-56 max-w-[60%]">
            <ProfileMenu label={overview.partner.name} subtitle={kind} anonymous={false} links={LINKS}
              extra={
                <form action={openOwnCompany}>
                  <button role="menuitem" className="flex min-h-11 w-full items-center rounded-lg px-3 py-2 text-left text-sm font-semibold text-n1 hover:bg-ice">
                    Minha empresa (diagnóstico e planos)
                  </button>
                </form>
              }
              placement="down"
              tone="dark"
            />
          </div>
        </div>
      </header>
      <main id="conteudo" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-8 sm:py-10">
        {children}
        <p className="mt-10 text-center text-xs text-muted">
          Retrato do ambiente na data da coleta. Não substitui análise jurídica nem garante aceitação ou indenização por seguradora.
          As declarações feitas à seguradora são de responsabilidade da empresa. A DataDops não é corretora nem seguradora.
        </p>
      </main>
    </div>
  );
}
