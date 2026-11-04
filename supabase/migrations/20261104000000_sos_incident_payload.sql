-- SOS: o job de aviso passa a levar o id do incidente, para o worker montar a mensagem completa (WhatsApp da equipe)
-- a partir do que o cliente respondeu. O e-mail continua levando só o número do chamado.
create or replace function public.open_incident(p_org uuid, p_description text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_member(p_org) then raise exception 'forbidden'; end if;
  if (select count(*) from public.incidents where org_id = p_org and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'rate_limited';
  end if;
  insert into public.incidents (org_id, opened_by, description)
  values (p_org, (select auth.uid()), trim(p_description))
  returning id into v_id;
  insert into public.alerts (org_id, severity, message)
  values (p_org, 'critico', 'SOS: incidente aberto pelo cliente (chamado ' || left(v_id::text, 8) || ')');
  insert into public.jobs (org_id, kind, payload)
  values (p_org, 'aviso', jsonb_build_object('tipo', 'sos', 'chamado', left(v_id::text, 8), 'incident_id', v_id));
  perform public.log_event(p_org, 'incident.open', v_id::text, '{}'::jsonb);
  return v_id;
end $$;
