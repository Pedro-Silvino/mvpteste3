import { billingEnabled } from "@/lib/billing/env";
import { getPainel } from "@/lib/painel-data";
import { loadPrices } from "@/lib/pricing-data";
import { createClient } from "@/lib/supabase/server";
import { PlanCards } from "../plan-cards";
import { PageHeader } from "../ui";

export const metadata = { title: "Planos — Sentinela" };

export default async function PlanosPage() {
  const [p, prices] = await Promise.all([getPainel(), createClient().then(loadPrices)]);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Planos"
        subtitle="Escolha como quer seguir: com um profissional ou pela plataforma. Na plataforma, você contrata na hora e começa a usar agora; a auditoria com profissional é uma proposta sob medida."
      />
      <PlanCards
        orgId={p.org.id}
        currentPlan={p.org.plan}
        requestedPlan={p.requestedPlan}
        requestedAudit={p.requestedAudit}
        anonymous={p.user.anonymous}
        prices={prices}
        billing={{ card: billingEnabled(), pix: billingEnabled() }}
      />
    </div>
  );
}
