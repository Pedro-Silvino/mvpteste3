import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { signOut } from "@/app/auth/actions";
import { leaveClientCompany } from "@/app/corretor/client-actions";
import { ORG_COOKIE } from "@/lib/org";
import { getPainel } from "@/lib/painel-data";
import { planName } from "@/lib/plans";
import { PROFILE_LINKS } from "@/lib/nav";
import { TOUR_STEPS, tourStorageKey } from "@/lib/tour";
import { ProcessingScreen } from "../_components/processing-screen";
import { AutoRefresh } from "../resultado/auto-refresh";
import { retryAssessment } from "./actions";
import { OnboardingTour } from "./onboarding-tour";
import { ProfileMenu } from "./profile-menu";
import { SidebarNav, SosLink } from "./sidebar-nav";

export const metadata = { title: "Painel — Sentinela", robots: { index: false, follow: false } };

export default async function PainelLayout({ children }: { children: ReactNode }) {
  const p = await getPainel();

  // Right after the questionnaire the report is still being built: show the animation and refresh until ready.
  if (!p.ready) {
    return (
      <main className="flex flex-1 items-center justify-center bg-surface px-4 py-12">
        {!p.failed && <AutoRefresh everyMs={1500} />}
        {p.failed ? (
          <div className="w-full max-w-xl rounded-3xl bg-white p-8 text-center shadow-lg shadow-n3/10">
            <h1 className="text-2xl font-bold text-n1">Não conseguimos gerar o relatório</h1>
            <p className="mt-2 text-muted">As suas respostas estão salvas. Peça de novo; costuma resolver em segundos.</p>
            <form action={retryAssessment} className="mt-6">
              <input type="hidden" name="assessmentId" value={p.assessment.id} />
              <button className="btn-primary px-6">Tentar de novo</button>
            </form>
            <p className="mt-4 text-sm text-muted">
              Se continuar, fale com a equipe DataDops e informe o domínio{" "}
              <b className="text-n1">{p.org.domain ?? p.org.name}</b>.
            </p>
            <form action={signOut} className="mt-4">
              <button className="link text-sm">Sair desta conta</button>
            </form>
            {p.user.anonymous && (
              <p className="mt-4 text-sm text-muted">
                Para não perder o acesso,{" "}
                <a href="/conta" className="link">
                  salve a sua conta com e-mail e senha
                </a>
                .
              </p>
            )}
          </div>
        ) : (
          <ProcessingScreen />
        )}
      </main>
    );
  }

  const label = p.org.domain ?? p.org.name;
  const menuLinks = p.isPartner ? [...PROFILE_LINKS, { href: "/corretor", label: "Minha carteira de clientes" }] : PROFILE_LINKS;
  // A broker working on a client company (chosen from the broker panel) sees a bar to go back.
  const actingAsClient = !!p.org.partner_id && (await cookies()).get(ORG_COOKIE)?.value === p.org.id;
  return (
    <div className="flex flex-1 bg-surface lg:min-h-screen">
      <OnboardingTour storageKey={tourStorageKey(p.org.id)} steps={TOUR_STEPS} />
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-n1 p-5 text-white lg:flex">
        <div>
          <p className="font-display text-lg font-extrabold tracking-wide">SENTINELA</p>
          <p className="text-xs text-sky">by DataDops</p>
        </div>
        <SidebarNav variant="side" plan={p.org.plan} />
        <div className="space-y-3 pt-4">
          <SosLink />
          <ProfileMenu label={label} subtitle={`Plano ${planName(p.org.plan)}`} anonymous={p.user.anonymous} links={menuLinks} placement="up" tone="dark" />
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-line bg-surface/90 px-4 py-3 backdrop-blur lg:hidden">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="font-display text-base font-extrabold tracking-wide text-n1">SENTINELA</p>
              <p className="max-w-[12rem] truncate text-xs text-muted">{label}</p>
            </div>
            <ProfileMenu label={label} subtitle={`Plano ${planName(p.org.plan)}`} anonymous={p.user.anonymous} links={menuLinks} placement="down" tone="light" />
          </div>
          <SidebarNav variant="top" plan={p.org.plan} />
        </header>

        <main className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-10">
          {actingAsClient && (
            <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-n1 px-4 py-3 text-sm text-white">
              <p>
                Você está atuando como <b>{label}</b> (cliente da sua carteira).
              </p>
              <form action={leaveClientCompany}>
                <button className="rounded-lg bg-sky px-4 py-2 font-semibold text-n1 hover:bg-ice">Voltar ao painel do corretor</button>
              </form>
            </div>
          )}
          {p.user.anonymous && (
            <p className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Este painel está só neste navegador.{" "}
              <a href="/conta" className="font-semibold underline">
                Salve com e-mail e senha
              </a>
              .
            </p>
          )}
          {children}
          <p className="mt-10 text-center text-xs text-muted">
            Retrato do ambiente na data da coleta. Não substitui análise jurídica nem garante aceitação ou indenização por
            seguradora. As declarações feitas à seguradora são de responsabilidade da empresa.
          </p>
        </main>
      </div>
    </div>
  );
}
