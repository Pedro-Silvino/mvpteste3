"""Limite de envios no banco (RATE_LIMIT_BACKEND=db) e agendador mensal desligável (SCHEDULER_IN_WORKER=0)."""

import json

import httpx
import pytest

from app import ingest
from app.db import SupabaseDb
from app.ingest import HybridLimiter


class FakeRateDb:
    """Mesmo contrato do banco: contador compartilhado, janela fixa. Sobrevive a 'reinício' porque não mora no limitador."""

    def __init__(self):
        self.counts: dict[str, int] = {}
        self.calls: list[tuple] = []
        self.fail = False

    def rate_hit(self, key, max_events, window_seconds):
        self.calls.append(("hit", key, max_events, window_seconds))
        if self.fail:
            raise httpx.ConnectError("sem rede")
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key] <= max_events

    def rate_blocked(self, key, max_events, window_seconds):
        self.calls.append(("blocked", key, max_events, window_seconds))
        if self.fail:
            raise httpx.ConnectError("sem rede")
        return self.counts.get(key, 0) >= max_events


def limiter(db, name="t", max_events=3):
    return HybridLimiter(name, max_events=max_events, window_seconds=600, db_getter=lambda: db)


def test_default_backend_is_memory_and_never_touches_the_database(monkeypatch):
    monkeypatch.delenv("RATE_LIMIT_BACKEND", raising=False)
    db = FakeRateDb()
    lim = limiter(db)
    assert [lim.allow("k") for _ in range(4)] == [True, True, True, False]
    assert lim.blocked("k") is True
    assert db.calls == []


def test_db_backend_counts_in_the_database(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_BACKEND", "db")
    db = FakeRateDb()
    lim = limiter(db)
    assert [lim.allow("k") for _ in range(4)] == [True, True, True, False]
    assert lim.blocked("k") is True
    assert db.counts == {lim._db_key("k"): 4}
    assert "k" not in str(db.counts)  # a chave vai com hash, não em claro


def test_db_limit_survives_a_restart_and_is_shared_between_instances(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_BACKEND", "db")
    db = FakeRateDb()
    first = limiter(db)
    for _ in range(3):
        first.allow("k")
    second = limiter(db)  # outro processo, ou o mesmo depois de um deploy
    assert second.blocked("k") is True
    assert second.allow("k") is False


def test_each_limiter_has_its_own_namespace(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_BACKEND", "db")
    db = FakeRateDb()
    a, b = limiter(db, "ingest"), limiter(db, "vendor")
    for _ in range(3):
        a.allow("same-key")
    assert a.blocked("same-key") is True
    assert b.blocked("same-key") is False


def test_database_failure_falls_back_to_the_memory_limit_instead_of_failing_the_request(monkeypatch):
    monkeypatch.setenv("RATE_LIMIT_BACKEND", "db")
    db = FakeRateDb()
    db.fail = True
    lim = limiter(db)
    assert [lim.allow("k") for _ in range(4)] == [True, True, True, False]  # a proteção continua, por instância
    assert lim.blocked("k") is True


def test_the_real_limiters_are_hybrid_so_the_switch_needs_no_code_change():
    # lê o código-fonte: outros testes trocam ingest.limiter por um RateLimiter simples e não restauram
    from pathlib import Path

    for module in (ingest, __import__("app.tprm.api", fromlist=["x"])):
        source = Path(module.__file__).read_text(encoding="utf-8")
        assert "limiter = HybridLimiter(" in source and "auth_failures = HybridLimiter(" in source, module.__name__


# ---- SupabaseDb: as duas funções RPC
def make_db(handler) -> SupabaseDb:
    db = SupabaseDb("https://exemplo.supabase.co", "chave-de-teste")
    db.client = httpx.Client(base_url="https://exemplo.supabase.co/rest/v1", transport=httpx.MockTransport(handler))
    return db


def test_rate_hit_calls_the_rpc_and_returns_the_boolean():
    seen = []

    def handler(request):
        seen.append(request)
        return httpx.Response(200, json=False)

    assert make_db(handler).rate_hit("ingest:abc", 10, 3600) is False
    assert seen[0].url.path.endswith("/rpc/rate_limit_hit")
    assert json.loads(seen[0].read()) == {"p_key": "ingest:abc", "p_max": 10, "p_window_seconds": 3600}


def test_rate_blocked_calls_the_rpc_and_returns_the_boolean():
    db = make_db(lambda r: httpx.Response(200, json=True))
    assert db.rate_blocked("ingest:abc", 10, 3600) is True


def test_rate_rpc_error_is_raised_so_the_caller_can_fall_back():
    db = make_db(lambda r: httpx.Response(500, json={"message": "x"}))
    with pytest.raises(httpx.HTTPStatusError):
        db.rate_hit("k", 1, 60)


# ---- agendador mensal no worker
def test_scheduler_in_worker_is_on_by_default_and_off_with_zero(monkeypatch):
    from app.main import scheduler_in_worker

    monkeypatch.delenv("SCHEDULER_IN_WORKER", raising=False)
    assert scheduler_in_worker() is True
    monkeypatch.setenv("SCHEDULER_IN_WORKER", "0")
    assert scheduler_in_worker() is False
    monkeypatch.setenv("SCHEDULER_IN_WORKER", "1")
    assert scheduler_in_worker() is True
