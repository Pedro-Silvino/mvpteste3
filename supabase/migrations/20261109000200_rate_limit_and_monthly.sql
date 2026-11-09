-- Limite de envios e verificação mensal no banco, para o worker poder rodar em mais de uma instância:
-- o contador deixa de morar na memória (some a cada deploy e dobra com 2 instâncias) e o agendamento mensal
-- passa a ser uma função SQL idempotente. Quem chama: o worker (service_role) e, depois, o pg_cron
-- (ver 20261109000300_schedule_cron). Nada aqui é exposto a anon ou usuário logado.

-- ===== Limite de envios (janela fixa; na virada da janela pode passar até 2x o máximo, ok para limite de abuso)
create table public.rate_events (
  key          text        not null check (char_length(key) between 1 and 200),
  window_start timestamptz not null,
  n            int         not null default 0,
  primary key (key, window_start)
);
alter table public.rate_events enable row level security;  -- sem policy: só o service_role (bypass) mexe
revoke all on table public.rate_events from anon, authenticated;

-- Conta um evento na janela atual. true = ainda dentro do limite; false = passou do máximo.
create or replace function public.rate_limit_hit(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_start timestamptz;
  v_n     int;
begin
  if p_key is null or p_key = '' or p_max < 1 or p_window_seconds < 1 then raise exception 'invalid_rate_limit'; end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.rate_events as e (key, window_start, n) values (p_key, v_start, 1)
  on conflict (key, window_start) do update set n = e.n + 1
  returning e.n into v_n;
  return v_n <= p_max;
end $$;

-- Já atingiu o máximo na janela atual? Não conta evento novo (usado antes de consultar o banco com um token).
create or replace function public.rate_limit_blocked(p_key text, p_max int, p_window_seconds int)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_start timestamptz;
begin
  if p_key is null or p_key = '' or p_max < 1 or p_window_seconds < 1 then raise exception 'invalid_rate_limit'; end if;
  v_start := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  return coalesce((select e.n from public.rate_events e where e.key = p_key and e.window_start = v_start), 0) >= p_max;
end $$;

-- Apaga janelas com mais de p_days dias (o pg_cron chama todo dia).
create or replace function public.rate_events_cleanup(p_days int default 2)
returns int
language plpgsql
set search_path = ''
as $$
declare
  v_deleted int;
begin
  delete from public.rate_events where window_start < now() - make_interval(days => p_days);
  get diagnostics v_deleted = row_count;
  return v_deleted;
end $$;

-- ===== Verificação mensal (mesma regra do agendador em Python, em uma transação)
-- Empresa com plano pago cujo último diagnóstico tem mais de p_interval_days dias, e não está em andamento, ganha um
-- diagnóstico "mensal" (cópia das respostas do último concluído) e um job. Devolve quantas empresas foram agendadas.
-- O lock de aviso faz duas chamadas simultâneas (duas instâncias, ou o cron e o worker) não duplicarem o trabalho.
create or replace function public.schedule_monthly(p_interval_days int default 30)
returns int
language plpgsql
set search_path = ''
as $$
declare
  v_org   record;
  v_last  record;
  v_src   record;
  v_new   uuid;
  v_count int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('sentinela.schedule_monthly')) then return 0; end if;

  for v_org in select o.id from public.organizations o where o.plan <> 'express' loop
    select a.status, a.created_at into v_last
      from public.assessments a where a.org_id = v_org.id order by a.created_at desc limit 1;
    continue when not found;
    continue when v_last.status in ('rascunho', 'processando');
    continue when v_last.created_at > now() - make_interval(days => p_interval_days);

    select a.id, a.created_by into v_src
      from public.assessments a where a.org_id = v_org.id and a.status = 'concluido' order by a.created_at desc limit 1;
    continue when not found;

    insert into public.assessments (org_id, kind, status, created_by)
      values (v_org.id, 'mensal', 'processando', v_src.created_by) returning id into v_new;
    insert into public.answers (assessment_id, question_id, value, answered_by)
      select v_new, a.question_id, a.value, a.answered_by from public.answers a where a.assessment_id = v_src.id;
    insert into public.jobs (org_id, assessment_id, kind) values (v_org.id, v_new, 'mensal');
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Só o worker e o cron (postgres) executam.
revoke all on function public.rate_limit_hit(text, int, int)    from public, anon, authenticated;
revoke all on function public.rate_limit_blocked(text, int, int) from public, anon, authenticated;
revoke all on function public.rate_events_cleanup(int)          from public, anon, authenticated;
revoke all on function public.schedule_monthly(int)             from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, int, int)    to service_role;
grant execute on function public.rate_limit_blocked(text, int, int) to service_role;
grant execute on function public.rate_events_cleanup(int)          to service_role;
grant execute on function public.schedule_monthly(int)             to service_role;
