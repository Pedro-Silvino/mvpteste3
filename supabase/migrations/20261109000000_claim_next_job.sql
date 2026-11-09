-- Fila de jobs paralela: o worker pega o próximo job em UMA chamada, e várias threads (ou instâncias) nunca recebem o mesmo.
-- Substitui o par "ler + atualizar se ainda pendente" do worker (seguro, mas com 2 viagens e perdedor dormindo).
-- Só o worker (service_role) executa. Ligar no worker com WORKER_CLAIM_RPC=1 depois de aplicar.
create or replace function public.claim_next_job(p_kinds text[])
returns setof public.jobs
language sql
set search_path = ''
as $$
  update public.jobs j
     set status = 'rodando', attempts = j.attempts + 1, started_at = now()
   where j.id = (
     select q.id
       from public.jobs q
      where q.status = 'pendente' and q.kind = any (p_kinds)
      order by q.created_at
      for update skip locked
      limit 1
   )
  returning j.*;
$$;

revoke all on function public.claim_next_job(text[]) from public, anon, authenticated;
grant execute on function public.claim_next_job(text[]) to service_role;
