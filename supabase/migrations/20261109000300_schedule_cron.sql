-- Agenda no banco (pg_cron) a verificação mensal e a limpeza do limite de envios.
-- Aplicar DEPOIS de 20261109000200_rate_limit_and_monthly. Só age se a extensão pg_cron estiver disponível no servidor
-- (no Supabase está); sem ela, o agendador continua no worker (SCHEDULER_IN_WORKER=1) e esta migração não faz nada.
-- Depois de aplicar e conferir `select * from cron.job`, desligue o agendador do worker com SCHEDULER_IN_WORKER=0.
-- Para desfazer: select cron.unschedule('sentinela-mensal'); select cron.unschedule('sentinela-rate-limit-limpeza');
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('sentinela-mensal', '0 */6 * * *', 'select public.schedule_monthly()');
    perform cron.schedule('sentinela-rate-limit-limpeza', '17 3 * * *', 'select public.rate_events_cleanup(2)');
  else
    raise notice 'pg_cron indisponível: o agendador mensal continua no worker (SCHEDULER_IN_WORKER=1)';
  end if;
end $$;
