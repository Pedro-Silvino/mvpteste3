import Link from "next/link";
import { CopyButton } from "@/app/_components/copy-button";
import { openClientCompany, openOwnCompany } from "@/app/corretor/client-actions";
import { Card, PageHeader } from "@/app/painel/ui";
import { formatDateTime } from "@/lib/assessment-data";
import { partnerLink, STAGE_LABEL } from "@/lib/partner-data";
import { inviteLinks } from "@/lib/partner-invite";
import { buildAccounts, filterAccounts, parseFilters, portfolioSummary, sortByAttention } from "@/lib/msp";
import { ownOrgId } from "@/lib/org";
import { appUrl, requirePartner } from "@/lib/partner-session";
import { LEVEL_CHIP, LEVEL_LABEL } from "@/lib/readiness";
import { QuotaCard } from "./quota-card";

const FILTERS = [
  { value: null, label: "Todos" },
  { value: "nao_pronta", label: "Ainda não prontos" },
  { value: "quase", label: "Quase prontos" },
  { value: "pronta", label: "Prontos" },
  { value: "sem_autorizacao", label: "Aguardando autorização" },
] as const;

export default async function CorretorHomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { overview, supabase, user } = await requirePartner();
  const { data: mine } = await supabase.from("memberships").select("org_id").eq("user_id", user.id);
  const ownerOrg = await ownOrgId(supabase, user.id);
  const hasOwnCompany = !!ownerOrg;
  const ownedOrgs = new Set((mine ?? []).map((m) => m.org_id as string));
  const filters = parseFilters(await searchParams);
  const link = partnerLink(await appUrl(), overview.partner.code);
  const message = `Olá! Preparei um diagnóstico gratuito de segurança digital para a sua empresa. Leva uns 15 minutos e mostra como estão os controles que as seguradoras de seguro cibernético costumam perguntar: ${link}`;

  const invite = inviteLinks(message);
  const clients = overview.clients;
  const ordered = sortByAttention(buildAccounts(clients));
  const summary = portfolioSummary(ordered);
  const rows = filterAccounts(ordered, filters).map(({ client: c, readiness: r }) => ({ c, r }));
  const done = clients.filter((c) => c.stage === "concluido").length;
  const authorized = summary.visible;
  const ready = summary.pronta;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Meus clientes"
        subtitle="Quem entrou pelo seu link, em que etapa está e se já tem as provas que a seguradora costuma pedir. A lista mostra primeiro quem mais precisa de atenção."
        action={
          <Link href="/corretor/cliente/novo" data-tour="partner:novo" className="btn-primary">
            Diagnóstico para um cliente
          </Link>
        }
      />
      <QuotaCard supabase={supabase} ownerOrg={ownerOrg} />

      <Card tour="partner:minha-empresa">
        <h2 className="text-lg font-bold text-n1">{hasOwnCompany ? "Sua própria empresa" : "Primeiro passo: o diagnóstico da sua empresa"}</h2>
        <p className="mt-1 text-sm text-muted">
          {hasOwnCompany
            ? "A sua empresa tem painel, relatório, planos e tutorial como qualquer cliente. Aqui você cuida da carteira; lá, da sua empresa."
            : "Antes de acompanhar os clientes, passe você mesmo pelo diagnóstico, com o mesmo processo de qualquer empresa. Leva cerca de 15 minutos."}
        </p>
        <form action={openOwnCompany} className="mt-3">
          <button className={hasOwnCompany ? "btn-secondary" : "btn-primary"}>{hasOwnCompany ? "Abrir o painel da minha empresa" : "Fazer o diagnóstico da minha empresa"}</button>
        </form>
      </Card>

      <Card tour="partner:convite">
        <h2 className="text-lg font-bold text-n1">Convidar um novo cliente</h2>
        <p className="mt-1 text-sm text-muted">Cada convite cria uma nova empresa na sua carteira: quem abrir este link faz o diagnóstico gratuito já ligado a você.</p>
        <p className="mt-3 break-all rounded-lg bg-ice/60 p-3 font-mono text-sm text-n1">{link}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <CopyButton text={link} label="Copiar link" className="btn-primary" />
          <CopyButton text={message} label="Copiar mensagem pronta" />
          <a href={invite.whatsapp} target="_blank" rel="noopener noreferrer" className="btn-secondary">
            Enviar por WhatsApp
          </a>
          <a href={invite.email} className="btn-secondary">
            Enviar por e-mail
          </a>
        </div>
        <p className="mt-3 text-xs text-muted">
          Você só vê a nota, os controles e as provas de um cliente depois que ele autorizar o compartilhamento na tela de cadastro ou no painel dele.
        </p>
      </Card>

      <div data-tour="partner:resumo" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Meus clientes", clients.length],
          ["Diagnóstico concluído", done],
          ["Autorizaram você a ver", authorized],
          ["Prontos para responder", ready],
        ].map(([label, n]) => (
          <Card key={label as string}>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
            <p className="mt-2 font-display text-4xl font-extrabold text-n1">{n}</p>
          </Card>
        ))}
      </div>

      <Card tour="partner:clientes">
        <h2 className="text-lg font-bold text-n1">Clientes ({rows.length})</h2>
        <nav aria-label="Filtro por prontidão" className="mt-3 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link key={f.label} href={f.value ? `/corretor?nivel=${f.value}` : "/corretor"} aria-current={filters.nivel === f.value ? "page" : undefined} className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${filters.nivel === f.value ? "bg-n1 text-white" : "bg-ice/60 text-n3 hover:bg-ice"}`}>
              {f.label}
            </Link>
          ))}
        </nav>
        {clients.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Nenhum cliente nesse filtro. Envie o seu link para começar.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="py-2 pr-3">Empresa</th>
                  <th className="py-2 pr-3">Etapa</th>
                  <th className="py-2 pr-3">Nota</th>
                  <th className="py-2 pr-3">Prontidão para o seguro</th>
                  <th className="py-2 pr-3">Provas</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map(({ c, r }) => (
                  <tr key={c.org_id}>
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-n1">{c.domain ?? "—"}</p>
                      <p className="text-xs text-muted">Entrou em {formatDateTime(c.created_at)}</p>
                    </td>
                    <td className="py-3 pr-3">{STAGE_LABEL[c.stage]}</td>
                    <td className="py-3 pr-3">{c.shared && c.score !== null ? c.score : "—"}</td>
                    <td className="py-3 pr-3">
                      {r ? (
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${LEVEL_CHIP[r.level]}`}>{LEVEL_LABEL[r.level]}</span>
                      ) : (
                        <span className="text-xs text-muted">Aguardando autorização do cliente</span>
                      )}
                    </td>
                    <td className="py-3 pr-3">{r ? `${r.essentialsWithEvidence} de ${r.essentialsTotal}` : "—"}</td>
                    <td className="space-y-1 py-3 text-right">
                      {ownedOrgs.has(c.org_id) && (
                        <form action={openClientCompany}>
                          <input type="hidden" name="orgId" value={c.org_id} />
                          <button className="link text-xs">Abrir painel do cliente</button>
                        </form>
                      )}
                      {c.shared && (
                        <Link href={`/corretor/cliente/${c.org_id}`} aria-label={`Ver detalhes de ${c.domain ?? "empresa"}`} className="link text-xs">
                          Ver detalhes
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
