import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDateTime } from "@/lib/assessment-data";
import { getPainel, loadFocus } from "@/lib/painel-data";
import { createClient } from "@/lib/supabase/server";
import { COMPANY_SHORTCUTS } from "@/lib/nav";
import { Card, PageHeader } from "../ui";
import { FrameworkPicker } from "../framework-picker";
import { ShortcutLinks } from "../shortcut-links";
import { CompanyForm } from "./company-form";
import { PartnerShareCard } from "./partner-share";
import { ScanAuthorizationCard } from "./scan-authorization";

export const metadata = { title: "Empresa — Sentinela" };

export default async function EmpresaPage() {
  const p = await getPainel();
  const focus = await loadFocus();
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const since = new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString();
  const { data: auth } = await supabase
    .from("authorizations")
    .select("accepted_at")
    .eq("org_id", p.org.id)
    .eq("kind", "scan_ativo")
    .gte("accepted_at", since)
    .order("accepted_at", { ascending: false })
    .limit(1);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Empresa & Plano"
        subtitle="Complete os dados quando quiser. Eles aparecem nos relatórios e nos documentos que a equipe prepara para você."
      />
      <ShortcutLinks title="Empresa & Plano" items={COMPANY_SHORTCUTS} />
      <Card className="max-w-2xl">
        <CompanyForm
          orgId={p.org.id}
          initial={{
            name: p.org.name,
            cnpj: p.org.cnpj ?? "",
            sector: p.org.sector ?? "",
            employeesRange: p.org.employees_range ?? "",
            domain: p.org.domain ?? "",
          }}
        />
      </Card>
      <Card className="max-w-2xl">
        <p className="eyebrow">Frameworks da avaliação</p>
        <h2 className="mt-1 text-lg font-bold text-n1">O que você precisa avaliar</h2>
        <p className="mt-1 text-sm text-muted">Escolhido no cadastro. Mude aqui se o seu caso mudar; a análise do painel acompanha.</p>
        <div className="mt-4">
          <FrameworkPicker orgId={p.org.id} selected={focus.frameworks} canEdit={focus.canEdit} />
        </div>
      </Card>
      {p.org.domain && p.guided && <ScanAuthorizationCard signedAt={auth?.[0] ? formatDateTime(auth[0].accepted_at) : null} domain={p.org.domain} />}
      {p.partner && <PartnerShareCard orgId={p.org.id} partnerName={p.partner.name} shared={p.partner.shared} />}
    </div>
  );
}
