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
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DE FUNCIONALIDADES FALHARAM"; exit 1; fi
echo "Todos os testes de funcionalidades passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 03_partners_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/03_partners_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DE CORRETORES FALHARAM"; exit 1; fi
echo "Todos os testes de corretores passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 03_worm_vault_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/03_worm_vault_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DO COFRE/TPRM FALHARAM"; exit 1; fi
echo "Todos os testes do cofre e do TPRM passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 04_wiring_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/04_wiring_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DA AMARRACAO FALHARAM"; exit 1; fi
echo "Todos os testes da amarração passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 05_launch_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/05_launch_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DO LANCAMENTO FALHARAM"; exit 1; fi
echo "Todos os testes do lançamento passaram: $(echo "$OUT" | grep -c '^ok:')"

echo "===== 06_partner_clients_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/06_partner_clients_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DOS CLIENTES DO CORRETOR FALHARAM"; exit 1; fi
echo "Todos os testes dos clientes do corretor passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== 07_queue_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/07_queue_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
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
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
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
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DA CONTRATACAO FALHARAM"; exit 1; fi
echo "Todos os testes da contratação passaram: $(echo "$OUT" | grep -c "^ok:")"

echo "===== 10_profiles_test.sql"
OUT="$(psql -d rls -f "$ROOT/supabase/tests/10_profiles_test.sql" 2>&1)"
echo "$OUT" | grep -E "^(ok|FAIL):" || true
echo "$OUT" | grep -iE "ERROR|FATAL" | grep -v "should have errored" || true
if echo "$OUT" | grep -q "^FAIL:"; then echo "TESTES DOS PERFIS FALHARAM"; exit 1; fi
echo "Todos os testes dos perfis passaram: $(echo "$OUT" | grep -c "^ok:")"
