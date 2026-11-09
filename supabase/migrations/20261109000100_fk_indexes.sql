-- Índices nas chaves estrangeiras que o advisor (unindexed_foreign_keys) apontou e que são filtradas ou apagadas em cascata.
-- Hoje o banco é pequeno; o DELETE em cascata de uma empresa e os joins por empresa/diagnóstico passam a usar índice.
-- As colunas de autoria (created_by, *_by) ficam de fora: ninguém filtra por elas.
create index if not exists jobs_org_id_idx                on public.jobs (org_id);
create index if not exists jobs_assessment_id_idx         on public.jobs (assessment_id) where assessment_id is not null;
create index if not exists documents_org_id_idx           on public.documents (org_id);
create index if not exists incidents_org_id_idx           on public.incidents (org_id);
create index if not exists agent_tokens_org_id_idx        on public.agent_tokens (org_id);
create index if not exists reports_assessment_id_idx      on public.reports (assessment_id) where assessment_id is not null;
create index if not exists scan_results_assessment_id_idx on public.scan_results (assessment_id) where assessment_id is not null;
create index if not exists partner_shares_partner_id_idx  on public.partner_shares (partner_id);
create index if not exists control_results_control_id_idx on public.control_results (control_id);
create index if not exists evidence_control_id_idx        on public.evidence (control_id);
create index if not exists alerts_control_id_idx          on public.alerts (control_id) where control_id is not null;
