#!/usr/bin/env bash
# Runs the RLS test against a throwaway local Postgres (no Docker needed).
# Usage: bash supabase/tests/run_local.sh   (PG_BIN overrides the Postgres bin folder)
set -euo pipefail

PG_BIN="${PG_BIN:-/c/Program Files/PostgreSQL/17/bin}"
PORT="${PORT:-54329}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DATA="$(mktemp -d)"
export PGCLIENTENCODING=UTF8

cleanup() { "$PG_BIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DATA"; }
trap cleanup EXIT

"$PG_BIN/initdb" -D "$DATA" -U postgres -A trust -E UTF8 >/dev/null
"$PG_BIN/pg_ctl" -D "$DATA" -o "-p $PORT" -l "$DATA/pg.log" -w start >/dev/null </dev/null

psql() { "$PG_BIN/psql" -h localhost -p "$PORT" -U postgres "$@"; }
psql -q -c "create database rls"
psql -d rls -q -v ON_ERROR_STOP=1 -f "$ROOT/supabase/tests/00_stubs_local.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  psql -d rls -q -v ON_ERROR_STOP=1 -f "$f"
done
psql -d rls -f "$ROOT/supabase/tests/01_rls_test.sql"

echo "===== 02_features_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/02_features_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DE FUNCIONALIDADES FALHARAM"; exit 1; fi
echo "Todos os testes de funcionalidades passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 03_partners_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/03_partners_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DE CORRETORES FALHARAM"; exit 1; fi
echo "Todos os testes de corretores passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 03_worm_vault_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/03_worm_vault_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DO COFRE/TPRM FALHARAM"; exit 1; fi
echo "Todos os testes do cofre e do TPRM passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 04_wiring_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/04_wiring_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DA AMARRACAO FALHARAM"; exit 1; fi
echo "Todos os testes da amarração passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 05_launch_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/05_launch_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DO LANCAMENTO FALHARAM"; exit 1; fi
echo "Todos os testes do lançamento passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 06_partner_clients_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/06_partner_clients_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DOS CLIENTES DO CORRETOR FALHARAM"; exit 1; fi
echo "Todos os testes dos clientes do corretor passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== 07_queue_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/07_queue_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DA FILA FALHARAM"; exit 1; fi
echo "Todos os testes da fila passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== concorrência do claim_next_job (12 sessões ao mesmo tempo, 72 tentativas, 40 jobs)"
psql -d rls -q -c "update public.jobs set status='ok'"
psql -d rls -q -c "insert into public.jobs(org_id,kind) select '00000000-0000-0000-0000-0000000000f1','aviso' from generate_series(1,40)"
CLAIMS="$(mktemp -d)"
for s in $(seq 1 12); do
  (
    for i in $(seq 1 6); do
      psql -d rls -q -At -c "set role service_role; select id from public.claim_next_job(array['aviso'])" >> "$CLAIMS/s$s.txt" 2>/dev/null
    done
  ) &
done
wait
TOTAL="$(cat "$CLAIMS"/s*.txt | grep -c '^[0-9a-f]\{8\}-' || true)"
UNIQUE="$(cat "$CLAIMS"/s*.txt | grep '^[0-9a-f]\{8\}-' | sort -u | wc -l | tr -d ' ')"
rm -rf "$CLAIMS"
echo "jobs pegos: $TOTAL, distintos: $UNIQUE (esperado: 40 e 40)"
if [ "$TOTAL" != "40" ] || [ "$UNIQUE" != "40" ]; then echo "FAIL: claim_next_job entregou job repetido ou perdeu job"; exit 1; fi
echo "ok: claim_next_job não repete job sob concorrência"

echo "===== 08_rate_limit_monthly_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/08_rate_limit_monthly_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DO LIMITE E DO AGENDADOR FALHARAM"; exit 1; fi
echo "Todos os testes do limite e do agendador passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== concorrência do rate_limit_hit (12 sessões x 5 chamadas, limite 30)"
HITS="$(mktemp -d)"
for s in $(seq 1 12); do
  (
    for i in $(seq 1 5); do
      psql -d rls -q -At -c "set role service_role; select public.rate_limit_hit('conc:x', 30, 86400)" >> "$HITS/s$s.txt" 2>/dev/null
    done
  ) &
done
wait
PASSED="$(cat "$HITS"/s*.txt | grep -c '^t$' || true)"
rm -rf "$HITS"
echo "chamadas liberadas: $PASSED (esperado: 30 de 60)"
if [ "$PASSED" != "30" ]; then echo "FAIL: o limite deixou passar mais (ou menos) que o máximo sob concorrência"; exit 1; fi
echo "ok: rate_limit_hit respeita o máximo sob concorrência"

echo "===== concorrência do schedule_monthly (6 sessões ao mesmo tempo, 1 empresa vencida)"
for s in $(seq 1 6); do
  psql -d rls -q -At -c "set role service_role; select public.schedule_monthly()" >/dev/null 2>&1 &
done
wait
MENSAIS="$(psql -d rls -q -At -c "select count(*) from public.assessments where org_id = '00000000-0000-0000-0000-0000000000b6' and kind = 'mensal'")"
JOBS="$(psql -d rls -q -At -c "select count(*) from public.jobs j join public.assessments a on a.id = j.assessment_id where a.org_id = '00000000-0000-0000-0000-0000000000b6' and j.kind = 'mensal'")"
echo "verificações mensais criadas: $MENSAIS, jobs: $JOBS (esperado: 1 e 1)"
if [ "$MENSAIS" != "1" ] || [ "$JOBS" != "1" ]; then echo "FAIL: o agendador duplicou a verificação mensal sob concorrência"; exit 1; fi
echo "ok: schedule_monthly não duplica sob concorrência"

echo "===== 09_subscribe_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/09_subscribe_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DA CONTRATACAO FALHARAM"; exit 1; fi
echo "Todos os testes da contratação passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== 10_profiles_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/10_profiles_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DOS PERFIS FALHARAM"; exit 1; fi
echo "Todos os testes dos perfis passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== 11_limits_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/11_limits_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DE LIMITES E ANALISE DE CLIENTE FALHARAM"; exit 1; fi
echo "Todos os testes de limites e análise de cliente passaram: $(echo "$OUT" | grep -c "^ok:")"

cid() { printf '00000000-0000-0000-0001-%012x' "$1"; }
as_user() { echo "select public.t_as('$1'); set role authenticated;"; }

echo "===== concorrência do teste grátis (8 sessões, 1 geração restante)"
OWN_A="00000000-0000-0000-0000-00000000ca01"; USER_A="00000000-0000-0000-0000-0000000000a1"
GENS="$(mktemp -d)"
for n in $(seq 1 8); do
  psql -d rls -q -At -c "$(as_user $USER_A) select public.generate_client_analysis('$OWN_A','$(cid $n)','parceiro',true,'v1')" > "$GENS/s$n.txt" 2>/dev/null &
done
wait
OKS="$(cat "$GENS"/s*.txt | grep -c '^{"id"' || true)"
USED="$(psql -d rls -q -At -c "select generations_used from public.trial_usage where cnpj_root = '31000001'")"
rm -rf "$GENS"
echo "gerações liberadas: $OKS (esperado: 1), contador: $USED (esperado: 3)"
if [ "$OKS" != "1" ] || [ "$USED" != "3" ]; then echo "FAIL: o teste grátis passou do limite sob concorrência"; exit 1; fi
echo "ok: teste grátis respeita o limite sob concorrência"

echo "===== concorrência do limite mensal do Simples (6 clientes diferentes, 1 vaga)"
OWN_B="00000000-0000-0000-0000-00000000cb02"; USER_B="00000000-0000-0000-0000-0000000000b1"
GENS="$(mktemp -d)"
for n in $(seq 9 14); do
  psql -d rls -q -At -c "$(as_user $USER_B) select public.generate_client_analysis('$OWN_B','$(cid $n)','parceiro',true,'v1')" > "$GENS/s$n.txt" 2>/dev/null &
done
wait
OKS="$(cat "$GENS"/s*.txt | grep -c '^{"id"' || true)"
COUNTED="$(psql -d rls -q -At -c "select count(*) from public.client_analyses where owner_org = '$OWN_B' and counted")"
rm -rf "$GENS"
echo "análises liberadas: $OKS (esperado: 1), contadas no mês: $COUNTED (esperado: 3)"
if [ "$OKS" != "1" ] || [ "$COUNTED" != "3" ]; then echo "FAIL: o limite mensal passou do máximo sob concorrência"; exit 1; fi
echo "ok: limite mensal respeita o máximo sob concorrência"

echo "===== concorrência do limite de clientes do grátis (6 registros, 1 vaga)"
OWN_C="00000000-0000-0000-0000-00000000cc03"; USER_C="00000000-0000-0000-0000-0000000000c1"
for n in $(seq 17 22); do
  psql -d rls -q -At -c "$(as_user $USER_C) select public.register_client('$OWN_C','$(cid $n)')" >/dev/null 2>&1 &
done
wait
CLIENTS="$(psql -d rls -q -At -c "select count(*) from public.portfolio_clients where owner_org = '$OWN_C'")"
echo "clientes na carteira: $CLIENTS (esperado: 3)"
if [ "$CLIENTS" != "3" ]; then echo "FAIL: o limite de clientes passou do máximo sob concorrência"; exit 1; fi
echo "ok: limite de clientes respeita o máximo sob concorrência"

echo "===== 12_monitoring_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/12_monitoring_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DO MONITORAMENTO FALHARAM"; exit 1; fi
echo "Todos os testes do monitoramento passaram: $(echo "$OUT" | grep -c "^ok:")"

mid() { printf '00000000-0000-0000-0003-%012x' "$1"; }
OWN_MA="00000000-0000-0000-0000-00000000d0a1"; OWN_MB="00000000-0000-0000-0000-00000000d0b1"; USER_M="00000000-0000-0000-0000-0000000000a9"

echo "===== concorrência do monitoramento incluído no plano (4 ativos, incluído 5, 6 ligações ao mesmo tempo)"
for n in $(seq 5 10); do
  psql -d rls -q -At -c "$(as_user $USER_M) select public.enable_monitoring('$OWN_MA','$(mid $n)','',true,'v1','parceiro')" >/dev/null 2>&1 &
done
wait
NOT_EXTRA="$(psql -d rls -q -At -c "select count(*) from public.monitored_clients where owner_org = '$OWN_MA' and status = 'ativo' and not is_extra")"
ACTIVE="$(psql -d rls -q -At -c "select count(*) from public.monitored_clients where owner_org = '$OWN_MA' and status = 'ativo'")"
echo "ativos: $ACTIVE (esperado: 10), dentro do incluído: $NOT_EXTRA (esperado: 5)"
if [ "$ACTIVE" != "10" ] || [ "$NOT_EXTRA" != "5" ]; then echo "FAIL: o incluído do plano foi ultrapassado sob concorrência"; exit 1; fi
echo "ok: o incluído do plano respeita o máximo sob concorrência"

echo "===== concorrência do agendador de monitoramento (6 chamadas, 5 clientes ativos)"
for s in $(seq 1 6); do
  psql -d rls -q -At -c "set role service_role; select public.schedule_monitoring(30)" >/dev/null 2>&1 &
done
wait
JOBS="$(psql -d rls -q -At -c "select count(*) from public.jobs where kind = 'monitor' and org_id in ('$(mid 11)','$(mid 12)','$(mid 13)','$(mid 14)','$(mid 15)')")"
DISTINCT="$(psql -d rls -q -At -c "select count(distinct org_id) from public.jobs where kind = 'monitor' and org_id in ('$(mid 11)','$(mid 12)','$(mid 13)','$(mid 14)','$(mid 15)')")"
echo "jobs de monitoramento: $JOBS, clientes distintos: $DISTINCT (esperado: 5 e 5)"
if [ "$JOBS" != "5" ] || [ "$DISTINCT" != "5" ]; then echo "FAIL: o agendador duplicou o monitoramento sob concorrência"; exit 1; fi
echo "ok: schedule_monitoring não duplica sob concorrência"

echo "===== concorrência do alerta (6 rodadas ao mesmo tempo com o mesmo problema)"
ALERTS="$(mktemp -d)"
for s in $(seq 1 6); do
  psql -d rls -q -At -c "set role service_role; select public.monitor_record_run('$(mid 15)', '{}'::jsonb, array['spf_removed'], '{}'::jsonb)" > "$ALERTS/s$s.txt" 2>/dev/null &
done
wait
NOTIFIED="$(cat "$ALERTS"/s*.txt | grep -c 'spf_removed' || true)"
REPORTS="$(psql -d rls -q -At -c "select count(*) from public.monitor_reports where client_org = '$(mid 15)'")"
rm -rf "$ALERTS"
echo "sessões que receberam o problema como novo: $NOTIFIED (esperado: 1), relatórios do mês: $REPORTS (esperado: 1)"
if [ "$NOTIFIED" != "1" ] || [ "$REPORTS" != "1" ]; then echo "FAIL: o mesmo alerta foi enviado mais de uma vez sob concorrência"; exit 1; fi
echo "ok: o alerta não se repete sob concorrência"

echo "===== 13_referrals_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/13_referrals_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DO EXTRATO DE INDICACOES FALHARAM"; exit 1; fi
echo "Todos os testes do extrato de indicações passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== 14_funnel_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/14_funnel_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DA MEDICAO FALHARAM"; exit 1; fi
echo "Todos os testes da medição passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== 15_manual_snapshot_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/15_manual_snapshot_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DO COLETOR SEM INSTALACAO FALHARAM"; exit 1; fi
echo "Todos os testes do coletor sem instalação passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== 16_billing_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/16_billing_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|ERRO|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DE COBRANCA FALHARAM"; exit 1; fi
echo "Todos os testes de cobrança passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== concorrência do envio manual (6 sessões ao mesmo tempo, mesma empresa)"
SN_ORG="00000000-0000-0000-0000-0000000f00c1"; SN_USER="00000000-0000-0000-0000-0000000f0001"
SN_REF="e07a8fabfcf3f1639864377557ed36209f6eb0a7b0db5f6721beca684ec43c26"
SN_SUM='{"machine":{"av_active":true,"av_age_days":0,"bitlocker":null,"is_laptop":true,"last_update_days":3,"os_supported":true,"user_is_local_admin":false}}'
for s in $(seq 1 6); do
  psql -d rls -q -At -c "$(as_user $SN_USER) select public.submit_manual_snapshot('$SN_ORG','1.0.0-clip','$SN_REF',now(),'$SN_SUM')" >/dev/null 2>&1 &
done
wait
SN_ROWS="$(psql -d rls -q -At -c "select count(*) from public.scan_results where org_id = '$SN_ORG'")"
SN_COMPL="$(psql -d rls -q -At -c "select count(*) from public.assessments where org_id = '$SN_ORG' and kind = 'completo'")"
SN_JOBS="$(psql -d rls -q -At -c "select count(*) from public.jobs where org_id = '$SN_ORG' and kind = 'processar' and status = 'pendente'")"
echo "envios gravados: $SN_ROWS (esperado: 6), avaliações completo: $SN_COMPL (esperado: 1), jobs pendentes: $SN_JOBS (esperado: 1)"
if [ "$SN_ROWS" != "6" ] || [ "$SN_COMPL" != "1" ] || [ "$SN_JOBS" != "1" ]; then echo "FAIL: o envio manual duplicou a avaliação ou o job sob concorrência"; exit 1; fi
echo "ok: o envio manual não duplica avaliação nem job sob concorrência"
