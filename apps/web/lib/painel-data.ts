import { redirect } from "next/navigation";
import { cache } from "react";
import { latestExternalScan } from "./assessment-data";
import { resolveOrg } from "./org";
import { isGuidedPlan, isPaidPlan, type PaidPlanId } from "./plans";
import { evaluateReadiness, type ControlStatus } from "./readiness";
import { resolveFrameworks } from "./frameworks";
import { scanGateOpen } from "./processing";
import { resolveProfile } from "./profiles";
import { createClient } from "./supabase/server";
import { threatExposure } from "./threats";

// Dados do painel em duas camadas:
//  1. getPainelCore: o mínimo para desenhar a moldura (quem é, qual empresa, nota, plano). Rápido; faz os redirecionamentos.
//  2. Carregadores por bloco (loadExposure, loadAlerts...): cada cartão pede só o que usa e aparece sozinho (Suspense).
// getPainel continua entregando tudo junto para as telas que ainda não são progressivas.
// Todas as consultas usam React cache: pedir de novo na mesma requisição não repete a ida ao banco.

const generic = () => new Error("load_failed"); // CLAUDE.md §4.17: mensagem genérica; o detalhe fica fora da tela.
type Raw<T> = { data: T | null; error: unknown };
const must = <T>(r: Raw<T>): T | null => {
  if (r.error) throw generic();
  return r.data;
};

export const getPainelCore = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/comecar");

  const { orgId, isPartner } = await resolveOrg(supabase, user.id);
  if (!orgId) redirect("/comecar");

  // Collector data produces a "completo" assessment (answers + what the collector saw). When there is one, it is what the panel shows.
  const [{ data: org }, { data: assessment }, { data: completo }] = await Promise.all([
    supabase.from("organizations").select("id, name, domain, plan, cnpj, sector, employees_range, partner_id").eq("id", orgId).maybeSingle(),
    supabase
      .from("assessments")
      .select("id, status, score, external_score, completed_at")
      .eq("org_id", orgId)
      .eq("kind", "express")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("assessments")
      .select("id, score")
      .eq("org_id", orgId)
      .eq("kind", "completo")
      .eq("status", "concluido")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!org) redirect("/comecar");
  if (!assessment) redirect("/comecar");
  if (assessment.status === "rascunho") redirect("/diagnostico");

  const [{ data: report }, scan] = await Promise.all([
    supabase.from("reports").select("created_at").eq("assessment_id", assessment.id).eq("kind", "express").limit(1).maybeSingle(),
    fetchScan(org.id),
  ]);
  // O painel só abre com a checagem pública feita (nota + relatório + site e e-mail). Há um limite de espera para a que nunca roda.
  const scanReady = scanGateOpen({ hasScan: !!scan, completedAt: assessment.completed_at, now: Date.now() });

  return {
    user: { id: user.id, anonymous: !!user.is_anonymous },
    isPartner,
    org,
    assessment,
    shownId: (completo?.id ?? assessment.id) as string,
    ready: assessment.status === "concluido" && assessment.score !== null && !!report && scanReady,
    failed: assessment.status === "erro",
    score: (completo?.score ?? assessment.score) as number | null,
    fromCollector: !!completo,
    savedOn: report?.created_at ?? null,
    paid: isPaidPlan(org.plan),
    // Médio onward: gaps with fix steps, documents, collector, dossier (see org_is_pro).
    guided: isGuidedPlan(org.plan),
    // Evidence is open to Médio and to companies referred by a broker or MSP (see org_can_collect_evidence).
    canCollectEvidence: isGuidedPlan(org.plan) || !!org.partner_id,
    profileComplete: !!org.cnpj && !!org.sector && !!org.employees_range && org.name !== org.domain,
  };
});

// ---- consultas por assunto (cada uma é independente e guardada em cache) ----

const fetchResults = cache(async (assessmentId: string) => {
  const supabase = await createClient();
  return supabase.from("control_results").select("control_id, status, source, divergence").eq("assessment_id", assessmentId);
});
const fetchScan = cache(async (orgId: string) => latestExternalScan(await createClient(), orgId));
const fetchEvidence = cache(async (orgId: string) => {
  const supabase = await createClient();
  return supabase.from("evidence").select("control_id").eq("org_id", orgId).limit(500);
});
const fetchRequests = cache(async (orgId: string) => {
  const supabase = await createClient();
  return supabase.from("alerts").select("message").eq("org_id", orgId).is("resolved_at", null).like("message", "Pedido de proposta:%").limit(1);
});
const fetchAlerts = cache(async (orgId: string) => {
  const supabase = await createClient();
  return supabase
    .from("alerts")
    .select("id, severity, message, created_at")
    .eq("org_id", orgId)
    .is("resolved_at", null)
    .not("message", "like", "Pedido de proposta:%")
    .order("created_at", { ascending: false })
    .limit(10);
});
const fetchAnswers = cache(async (assessmentId: string) => {
  const supabase = await createClient();
  return supabase.from("answers").select("question_id, value").eq("assessment_id", assessmentId);
});
const fetchHistory = cache(async (orgId: string) => {
  const supabase = await createClient();
  return supabase.from("reports").select("id, kind, storage_path, created_at").eq("org_id", orgId).order("created_at", { ascending: false }).limit(36);
});
// Who referred this company and whether it authorized sharing (null = no broker).
const fetchPartner = cache(async (orgId: string, hasPartner: boolean) => {
  if (!hasPartner) return { data: null, error: null } as Raw<unknown>;
  const supabase = await createClient();
  return supabase.rpc("org_partner_status", { p_org: orgId });
});

const parseRequest = (requests: { message: string }[] | null) => ({
  requestedPlan: (requests?.[0]?.message.split("plano ")[1] as PaidPlanId | undefined) ?? null,
  requestedAudit: !!requests?.[0]?.message.includes("auditoria"),
});
const statusMap = (rows: { control_id: string; status: string }[]) => Object.fromEntries(rows.map((r) => [r.control_id, r.status as ControlStatus]));

// ---- carregadores dos blocos: erro de consulta vira exceção, que o BlockBoundary mostra só naquele cartão ----

export async function loadRequest() {
  const core = await getPainelCore();
  return parseRequest(must(await fetchRequests(core.org.id)));
}

export async function loadScan() {
  const core = await getPainelCore();
  return fetchScan(core.org.id);
}

export async function loadExposure() {
  const core = await getPainelCore();
  const [res, scan] = await Promise.all([fetchResults(core.shownId), fetchScan(core.org.id)]);
  const rows = must(res) ?? [];
  return { rows, scan, threats: threatExposure(rows, scan?.checks) };
}

// Porta de entrada (perfil), frameworks marcados e se quem está vendo pode mudá-los. Leitura leve: sem as colunas (banco sem a
// migração) devolve só LGPD e sem perfil; a tela continua funcionando.
export async function loadFocus() {
  const core = await getPainelCore();
  const supabase = await createClient();
  const [{ data, error }, { data: member }] = await Promise.all([
    supabase.from("organizations").select("profile, frameworks").eq("id", core.org.id).maybeSingle(),
    supabase.from("memberships").select("role").eq("org_id", core.org.id).eq("user_id", core.user.id).maybeSingle(),
  ]);
  const row = error ? null : (data as { profile?: unknown; frameworks?: unknown } | null);
  const profile = resolveProfile(row?.profile);
  return { profile, frameworks: resolveFrameworks(row?.frameworks, profile), canEdit: ["owner", "ti"].includes(member?.role ?? "") };
}

export async function loadAlerts() {
  const core = await getPainelCore();
  return must(await fetchAlerts(core.org.id)) ?? [];
}

// ---- tudo junto (telas que ainda não são progressivas) ----

export const getPainel = cache(async () => {
  const core = await getPainelCore();
  const orgId = core.org.id;
  const [{ data: answers }, { data: results }, { data: requests }, scan, { data: alerts }, { data: history }, { data: evidence }, { data: partnerStatus }] = await Promise.all([
    fetchAnswers(core.assessment.id),
    fetchResults(core.shownId),
    fetchRequests(orgId),
    fetchScan(orgId),
    fetchAlerts(orgId),
    fetchHistory(orgId),
    fetchEvidence(orgId),
    fetchPartner(orgId, !!core.org.partner_id),
  ]);

  const rows = results ?? [];
  const partner = partnerStatus as { name: string; shared: boolean } | null;
  const evidenceControls = [...new Set((evidence ?? []).map((e) => e.control_id))];
  return {
    ...core,
    partner,
    evidenceControls,
    readiness: evaluateReadiness(statusMap(rows), evidenceControls),
    ...parseRequest(requests),
    answers: new Map((answers ?? []).map((a) => [a.question_id, a.value])),
    rows,
    scan,
    alerts: alerts ?? [],
    history: history ?? [],
    threats: threatExposure(rows, scan?.checks),
  };
});
