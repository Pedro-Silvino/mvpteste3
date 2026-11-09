"""Fila paralela: várias threads de job sem repetir job, PDFs simultâneos limitados e claim em uma viagem só."""

import json
import threading
import time

import httpx

from app import report, runner
from app.db import SupabaseDb


# ---- PDFs simultâneos (cada Chromium pesa ~512 MB)
def test_render_pdf_never_runs_more_than_the_configured_number_at_once(monkeypatch):
    running, peak, lock = 0, 0, threading.Lock()

    def fake_render(html, footer=None):
        nonlocal running, peak
        with lock:
            running += 1
            peak = max(peak, running)
        time.sleep(0.05)
        with lock:
            running -= 1
        return b"%PDF"

    monkeypatch.setattr(report, "_render_pdf", fake_render)
    report.set_pdf_concurrency(2)
    threads = [threading.Thread(target=report.render_pdf, args=("<p>x</p>",)) for _ in range(8)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert peak == 2


def test_pdf_concurrency_from_env_is_clamped(monkeypatch):
    monkeypatch.setenv("PDF_CONCURRENCY", "99")
    assert report.pdf_concurrency_from_env() == 4
    monkeypatch.setenv("PDF_CONCURRENCY", "abc")
    assert report.pdf_concurrency_from_env() == 2
    monkeypatch.delenv("PDF_CONCURRENCY")
    assert report.pdf_concurrency_from_env() == 2


# ---- várias threads de job
class QueueDb:
    """Banco falso com uma fila protegida por lock: claim_job entrega cada job a uma thread só."""

    def __init__(self, n):
        self.pending = [{"id": f"j{i}", "kind": "aviso", "org_id": "o", "attempts": 1} for i in range(n)]
        self.lock = threading.Lock()
        self.claimed_by: dict[str, str] = {}
        self.stale_calls = 0

    def claim_job(self):
        with self.lock:
            if not self.pending:
                return None
            job = self.pending.pop(0)
            self.claimed_by[job["id"]] = threading.current_thread().name
            return job

    def requeue_stale_jobs(self):
        self.stale_calls += 1


def test_workers_share_one_queue_without_repeating_a_job(monkeypatch):
    db = QueueDb(30)
    seen: list[str] = []
    seen_lock = threading.Lock()

    def fake_process_one(d):
        job = d.claim_job()
        if job is None:
            return False
        time.sleep(0.01)
        with seen_lock:
            seen.append(job["id"])
        return True

    monkeypatch.setattr(runner, "process_one", fake_process_one)
    stop = threading.Event()
    threads = runner.start_workers(lambda: db, concurrency=3, idle_seconds=0.01, stop=stop)
    deadline = time.time() + 5
    while len(seen) < 30 and time.time() < deadline:
        time.sleep(0.02)
    stop.set()
    [t.join(timeout=2) for t in threads]
    assert sorted(seen) == sorted(f"j{i}" for i in range(30))  # todos, cada um uma vez
    assert len(set(db.claimed_by.values())) > 1  # mais de uma thread trabalhou


def test_only_the_first_worker_recovers_stuck_jobs(monkeypatch):
    dbs: list[QueueDb] = []

    def make():
        d = QueueDb(0)
        dbs.append(d)
        return d

    monkeypatch.setattr(runner, "process_one", lambda d: False)
    stop = threading.Event()
    threads = runner.start_workers(make, concurrency=3, idle_seconds=0.01, stop=stop)
    time.sleep(0.1)
    stop.set()
    [t.join(timeout=2) for t in threads]
    assert [d.stale_calls > 0 for d in dbs].count(True) == 1


def test_concurrency_from_env_is_clamped(monkeypatch):
    monkeypatch.setenv("WORKER_CONCURRENCY", "50")
    assert runner.concurrency_from_env() == 8
    monkeypatch.setenv("WORKER_CONCURRENCY", "0")
    assert runner.concurrency_from_env() == 1
    monkeypatch.setenv("WORKER_CONCURRENCY", "x")
    assert runner.concurrency_from_env() == 1
    monkeypatch.delenv("WORKER_CONCURRENCY")
    assert runner.concurrency_from_env() == 1


# ---- claim em uma viagem (função claim_next_job, FOR UPDATE SKIP LOCKED)
def _db(handler):
    db = SupabaseDb("https://exemplo.supabase.co", "chave-de-teste")
    db.client = httpx.Client(base_url="https://exemplo.supabase.co/rest/v1", transport=httpx.MockTransport(handler))
    return db


def test_claim_via_rpc_is_one_request_and_returns_the_job():
    seen: list[httpx.Request] = []

    def handler(request):
        seen.append(request)
        return httpx.Response(200, json=[{"id": "j1", "kind": "processar", "attempts": 1}])

    db = _db(handler)
    db.claim_rpc = True
    job = db.claim_job()
    assert job["id"] == "j1"
    assert len(seen) == 1 and seen[0].url.path.endswith("/rpc/claim_next_job")
    kinds = json.loads(seen[0].content)["p_kinds"]
    assert "processar" in kinds and "evidencia" in kinds and "aviso" in kinds


def test_claim_via_rpc_returns_none_when_the_queue_is_empty():
    db = _db(lambda r: httpx.Response(200, json=[]))
    db.claim_rpc = True
    assert db.claim_job() is None


def test_claim_defaults_to_the_old_two_step_claim():
    seen: list[httpx.Request] = []
    db = _db(lambda r: (seen.append(r), httpx.Response(200, json=[]))[1])
    assert db.claim_rpc is False
    db.claim_job()
    assert seen[0].method == "GET" and seen[0].url.path.endswith("/jobs")
