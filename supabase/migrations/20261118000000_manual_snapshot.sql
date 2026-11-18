-- Coletor sem instalação (área de transferência): o dono cola o resumo e o banco valida, grava e pede o recálculo.
-- Mesmo contrato do worker/app/ingest.py (campo desconhecido é recusado; só hash da máquina, nunca o nome).
-- Só uma função nova: não altera tabela, política nem função existente.
-- NÃO aplicar no remoto sem o ok do Pedro (CLAUDE.md §3).
--
-- COMO DESFAZER:
--   drop function public.submit_manual_snapshot(uuid, text, text, timestamptz, text);

create or replace function public.submit_manual_snapshot(
  p_org uuid, p_collector_version text, p_device_ref text, p_collected_at timestamptz, p_summary_text text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_summary jsonb;
  v_machine jsonb;
  v_key text;
  v_exp record;
  v_asmt uuid;
  v_bool_keys text[] := array['os_supported', 'av_active', 'user_is_local_admin', 'is_laptop', 'bitlocker'];
  v_days_keys text[] := array['last_update_days', 'av_age_days'];
begin
  -- quem pode: dono ou TI da empresa, em plano guiado (mesma regra da página do coletor)
  if not public.has_role(p_org, array['owner', 'ti']) then raise exception 'forbidden'; end if;
  if not public.org_is_pro(p_org) then raise exception 'plan_required'; end if;

  -- campos de cabeçalho
  if p_collector_version is null or p_collector_version !~ '^[0-9A-Za-z.-]{1,20}$' or p_collector_version !~ '-clip$' then raise exception 'invalid_snapshot'; end if;  -- origem fixa: o limite diário e a rastreabilidade dependem do sufixo
  if p_device_ref is null or p_device_ref !~ '^[a-f0-9]{16,64}$' then raise exception 'invalid_snapshot'; end if;
  if p_collected_at is null or p_collected_at > now() + interval '5 minutes' or p_collected_at < now() - interval '24 hours' then
    raise exception 'invalid_snapshot';
  end if;
  if p_summary_text is null or char_length(p_summary_text) > 2000 then raise exception 'invalid_snapshot'; end if;

  -- resumo: exatamente {"machine": {7 campos}}, tipos e faixas conferidos
  begin
    v_summary := p_summary_text::jsonb;
  exception when others then
    raise exception 'invalid_snapshot';
  end;
  if jsonb_typeof(v_summary) <> 'object' or (select array_agg(k order by k) from jsonb_object_keys(v_summary) k) is distinct from array['machine'] then
    raise exception 'invalid_snapshot';
  end if;
  v_machine := v_summary -> 'machine';
  if jsonb_typeof(v_machine) <> 'object'
     or (select array_agg(k order by k) from jsonb_object_keys(v_machine) k) is distinct from
        (select array_agg(k order by k) from unnest(v_bool_keys || v_days_keys) k) then
    raise exception 'invalid_snapshot';
  end if;
  foreach v_key in array v_bool_keys loop
    if jsonb_typeof(v_machine -> v_key) not in ('boolean', 'null') then raise exception 'invalid_snapshot'; end if;
  end loop;
  foreach v_key in array v_days_keys loop
    if jsonb_typeof(v_machine -> v_key) not in ('number', 'null') then raise exception 'invalid_snapshot'; end if;
    if jsonb_typeof(v_machine -> v_key) = 'number'
       and ((v_machine ->> v_key) !~ '^[0-9]{1,5}$' or (v_machine ->> v_key)::int > 36500) then
      raise exception 'invalid_snapshot';
    end if;
  end loop;

  -- uma empresa por vez: o limite e a criação da avaliação "completo" não podem correr em duplicidade
  perform pg_advisory_xact_lock(hashtextextended('manual-snapshot:' || p_org::text, 0));
  if (select count(*) from public.scan_results
       where org_id = p_org and module = 'windows' and collector_version like '%-clip' and received_at > now() - interval '24 hours') >= 30 then
    raise exception 'rate_limited';
  end if;

  insert into public.scan_results (org_id, module, collector_version, device_ref, summary, sha256, collected_at)
  values (p_org, 'windows', p_collector_version, p_device_ref, v_summary,
          encode(extensions.digest(p_summary_text, 'sha256'), 'hex'), p_collected_at);

  -- pede o recálculo, como o worker faz ao receber do coletor (enqueue_completo)
  select id, created_by into v_exp from public.assessments
   where org_id = p_org and kind = 'express' and status = 'concluido' order by created_at desc limit 1;
  if found then
    select id into v_asmt from public.assessments where org_id = p_org and kind = 'completo' order by created_at desc limit 1;
    if found then
      update public.assessments set status = 'processando' where id = v_asmt;
    else
      insert into public.assessments (org_id, kind, status, created_by) values (p_org, 'completo', 'processando', v_exp.created_by) returning id into v_asmt;
      insert into public.answers (assessment_id, question_id, value, answered_by)
      select v_asmt, a.question_id, a.value, a.answered_by from public.answers a where a.assessment_id = v_exp.id;
    end if;
    if not exists (select 1 from public.jobs where assessment_id = v_asmt and kind = 'processar' and status in ('pendente', 'rodando')) then
      insert into public.jobs (org_id, assessment_id, kind, payload) values (p_org, v_asmt, 'processar', '{"completo": true}'::jsonb);
    end if;
  end if;

  perform public.log_event(p_org, 'snapshot.manual', left(p_device_ref, 8), jsonb_build_object('collector_version', p_collector_version));
end $$;

revoke all on function public.submit_manual_snapshot(uuid, text, text, timestamptz, text) from public, anon;
grant execute on function public.submit_manual_snapshot(uuid, text, text, timestamptz, text) to authenticated;
