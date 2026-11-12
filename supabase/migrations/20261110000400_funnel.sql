-- E5: medição por origem (perfil e parceiro). Funil agregado, sem dado pessoal e sem cookie de terceiros.
-- O evento guarda só QUAL degrau e QUAL empresa (identificador interno), uma vez por degrau. Perfil e parceiro vêm da própria empresa
-- na hora de ler, então o que foi escolhido depois (por exemplo o perfil) conta certo. Excluir a empresa apaga os eventos dela.
-- Origem desconhecida (sem parceiro) conta como 'direto'; sem perfil conta como 'sem-perfil'.
-- Só triggers novos (aditivos) nas tabelas existentes; nenhuma função ou política existente muda.
--
-- COMO DESFAZER (rodar na ordem):
--   drop trigger funnel_org_started on public.organizations; drop trigger funnel_org_configured on public.organizations;
--   drop trigger funnel_assessment_done on public.assessments; drop trigger funnel_analysis on public.client_analyses;
--   drop trigger funnel_plan_subscription on public.plan_subscriptions; drop trigger funnel_plan_request on public.alerts;
--   drop function public.funnel_record(uuid, text), public.funnel_trg_org_started(), public.funnel_trg_org_configured(),
--     public.funnel_trg_assessment_done(), public.funnel_trg_analysis(), public.funnel_trg_plan_subscription(),
--     public.funnel_trg_plan_request(), public.staff_funnel(date, date);
--   drop table public.funnel_events;

create table public.funnel_events (
  id          bigint generated always as identity primary key,
  org_id      uuid not null references public.organizations(id) on delete cascade,
  event       text not null check (event in ('iniciou', 'terminou', 'configurou', 'gerou_analise', 'pediu_plano')),
  occurred_at timestamptz not null default now(),
  unique (org_id, event)                                   -- a mesma empresa não conta duas vezes no mesmo degrau
);
create index on public.funnel_events (event, occurred_at);

alter table public.funnel_events enable row level security;
create policy fe_staff on public.funnel_events for select to authenticated using (public.is_staff());
revoke insert, update, delete, truncate on public.funnel_events from anon, authenticated;
revoke all on public.funnel_events from anon;

create or replace function public.funnel_record(p_org uuid, p_event text)
returns void language sql security definer set search_path = '' as $$
  insert into public.funnel_events (org_id, event) values (p_org, p_event) on conflict (org_id, event) do nothing;
$$;
revoke all on function public.funnel_record(uuid, text) from public, anon, authenticated;

create or replace function public.funnel_trg_org_started() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.funnel_record(new.id, 'iniciou'); return new; end $$;
create or replace function public.funnel_trg_org_configured() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.funnel_record(new.id, 'configurou'); return new; end $$;
create or replace function public.funnel_trg_assessment_done() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.funnel_record(new.org_id, 'terminou'); return new; end $$;
create or replace function public.funnel_trg_analysis() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.funnel_record(new.owner_org, 'gerou_analise'); return new; end $$;
create or replace function public.funnel_trg_plan_subscription() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.funnel_record(new.org_id, 'pediu_plano'); return new; end $$;
create or replace function public.funnel_trg_plan_request() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform public.funnel_record(new.org_id, 'pediu_plano'); return new; end $$;
revoke all on function public.funnel_trg_org_started(), public.funnel_trg_org_configured(), public.funnel_trg_assessment_done(),
  public.funnel_trg_analysis(), public.funnel_trg_plan_subscription(), public.funnel_trg_plan_request() from public, anon, authenticated;

create trigger funnel_org_started after insert on public.organizations for each row execute function public.funnel_trg_org_started();
create trigger funnel_org_configured after update of configured_at on public.organizations
  for each row when (old.configured_at is null and new.configured_at is not null) execute function public.funnel_trg_org_configured();
create trigger funnel_assessment_done after update of status on public.assessments
  for each row when (new.status = 'concluido' and old.status is distinct from 'concluido' and new.kind = 'express') execute function public.funnel_trg_assessment_done();
create trigger funnel_analysis after insert on public.client_analyses for each row execute function public.funnel_trg_analysis();
create trigger funnel_plan_subscription after insert on public.plan_subscriptions for each row execute function public.funnel_trg_plan_subscription();
create trigger funnel_plan_request after insert on public.alerts
  for each row when (new.org_id is not null and new.message like 'Pedido de proposta:%') execute function public.funnel_trg_plan_request();

-- Base de comparação: empresas que já existiam entram como "iniciou" na data em que foram criadas.
insert into public.funnel_events (org_id, event, occurred_at) select id, 'iniciou', created_at from public.organizations on conflict do nothing;

-- Painel da equipe: uma linha por origem (código do parceiro ou 'direto') e perfil, no período (datas de São Paulo).
create or replace function public.staff_funnel(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'forbidden'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(q)::jsonb order by q.origem, q.perfil) from (
      select coalesce(p.code, 'direto') as origem, coalesce(o.profile, 'sem-perfil') as perfil,
             count(*) filter (where e.event = 'iniciou') as iniciou,
             count(*) filter (where e.event = 'terminou') as terminou,
             count(*) filter (where e.event = 'configurou') as configurou,
             count(*) filter (where e.event = 'gerou_analise') as gerou_analise,
             count(*) filter (where e.event = 'pediu_plano') as pediu_plano
        from public.funnel_events e
        join public.organizations o on o.id = e.org_id
        left join public.partners p on p.id = o.partner_id
       where (e.occurred_at at time zone 'America/Sao_Paulo')::date between p_from and p_to
       group by 1, 2
    ) q
  ), '[]'::jsonb);
end $$;
revoke all on function public.staff_funnel(date, date) from public, anon;
grant execute on function public.staff_funnel(date, date) to authenticated;
