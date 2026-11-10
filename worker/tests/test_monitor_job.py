"""Job 'monitor' no runner (E3): foto pública, comparação, registro atômico no banco e e-mails conforme o modo."""

import pytest

from app import monitoring, runner
from app.db import JOB_KINDS
from app.runner import process_one

OK = {"X01": "ok", "X02": "ok", "X03": "ok", "X04": "ok", "X05": "ok", "X06": "ok"}
SNAP_OK = {"checks": dict(OK), "fp": {"spf": "aaaa", "dmarc": "bbbb"}}


class MonDb:
    def __init__(self, target, prev=None, record=None):
        self.job = {"id": "j1", "org_id": "client-1", "kind": "monitor", "attempts": 1, "payload": {}}
        self.target, self.prev = target, prev
        self.record = record or {"skipped": False, "first_run": False, "new": [], "report_id": "r1"}
        self.recorded, self.finished = [], []

    def claim_job(self):
        j, self.job = self.job, None
        return j

    def monitor_target(self, client):
        return self.target

    def monitor_snapshot(self, client):
        return self.prev

    def monitor_record_run(self, client, snapshot, present, summary):
        self.recorded.append((client, snapshot, present, summary))
        return self.record

    def owner_email(self, org):
        return "parceiro@exemplo.test"

    def finish_job(self, job_id, status, error=None):
        self.finished.append((job_id, status, error))


TARGET = {"status": "ativo", "report_mode": "parceiro", "contact_email": "cliente@exemplo.test", "owner_org": "owner-1", "domain": "empresa.example", "stop_sig": "sig"}


@pytest.fixture
def mail(monkeypatch):
    sent = []
    monkeypatch.setattr(runner, "send_email", lambda to, subject, html, transport=None: sent.append((to, subject, html)) or True)
    monkeypatch.setenv("APP_ORIGIN", "https://app.test")
    return sent


def scan_returns(monkeypatch, checks=None, spf="aaaa", dmarc="bbbb"):
    snap = {"checks": {**OK, **(checks or {})}, "fp": {"spf": spf, "dmarc": dmarc}}
    monkeypatch.setattr(runner, "take_snapshot", lambda domain: snap)
    return snap


def test_job_kind_is_claimed_by_the_worker():
    assert "monitor" in JOB_KINDS


def test_no_change_means_only_the_monthly_report_to_the_partner(monkeypatch, mail):
    scan_returns(monkeypatch)
    db = MonDb(TARGET, prev=SNAP_OK)
    process_one(db)
    assert db.finished == [("j1", "ok", None)]
    assert db.recorded[0][2] == []  # nenhum problema presente
    assert [m[0] for m in mail] == ["parceiro@exemplo.test"] and "Nenhuma mudança" in mail[0][2]


def test_a_change_is_recorded_and_alerts_the_partner(monkeypatch, mail):
    scan_returns(monkeypatch, {"X01": "falha"}, spf=None)
    db = MonDb(TARGET, prev=SNAP_OK, record={"skipped": False, "first_run": False, "new": ["spf_removed"], "report_id": "r1"})
    process_one(db)
    assert db.recorded[0][2] == ["spf_removed"]
    kinds = [m[1] for m in mail]
    assert kinds.count("Sentinela: algo mudou na checagem do mês") == 2  # relatório com mudança + alerta ao parceiro
    assert all(m[0] == "parceiro@exemplo.test" for m in mail)


def test_a_repeated_problem_sends_no_alert_when_the_database_says_it_is_not_new(monkeypatch, mail):
    scan_returns(monkeypatch, {"X04": "parcial"})
    db = MonDb(TARGET, prev=SNAP_OK, record={"skipped": False, "first_run": False, "new": [], "report_id": None})
    process_one(db)
    assert mail == []  # nem alerta (não é novo), nem relatório (já saiu neste mês)


def test_direct_mode_writes_to_the_client_with_the_stop_link(monkeypatch, mail):
    scan_returns(monkeypatch)
    db = MonDb({**TARGET, "report_mode": "direto"}, prev=SNAP_OK)
    process_one(db)
    to, _, html = mail[0]
    assert to == "cliente@exemplo.test" and "https://app.test/parar/client-1/sig" in html


def test_first_run_is_a_baseline_and_sends_no_alert(monkeypatch, mail):
    scan_returns(monkeypatch, {"X04": "parcial"})
    db = MonDb(TARGET, prev=None, record={"skipped": False, "first_run": True, "new": ["cert_expiring"], "report_id": "r1"})
    process_one(db)
    assert [m[1] for m in mail] == ["Sentinela: relatório mensal"]


@pytest.mark.parametrize("status", ["parado", "pausado", "none"])
def test_stopped_paused_or_unknown_clients_are_not_even_scanned(monkeypatch, mail, status):
    monkeypatch.setattr(runner, "take_snapshot", lambda d: (_ for _ in ()).throw(AssertionError("não deveria consultar")))
    db = MonDb({**TARGET, "status": status})
    process_one(db)
    assert db.recorded == [] and mail == [] and db.finished == [("j1", "ok", None)]


def test_a_run_skipped_by_the_database_sends_nothing(monkeypatch, mail):
    scan_returns(monkeypatch)
    db = MonDb(TARGET, prev=SNAP_OK, record={"skipped": True})
    process_one(db)
    assert mail == []


def test_invalid_domain_fails_the_job_without_scanning(monkeypatch, mail):
    monkeypatch.setattr(runner, "take_snapshot", lambda d: (_ for _ in ()).throw(AssertionError("não deveria consultar")))
    db = MonDb({**TARGET, "domain": "localhost"})
    process_one(db)
    assert db.finished == [("j1", "erro", "invalid_domain")]


def test_email_failure_does_not_fail_the_job(monkeypatch):
    scan_returns(monkeypatch)
    monkeypatch.setattr(runner, "send_email", lambda *a, **k: False)
    db = MonDb(TARGET, prev=SNAP_OK)
    process_one(db)
    assert db.finished == [("j1", "ok", None)]


def test_the_runner_uses_the_monitoring_module():
    assert runner.take_snapshot is monitoring.take_snapshot


def test_scheduler_asks_the_database_for_monitor_jobs_and_survives_an_old_database():
    from app.monthly import schedule_monitoring

    class WithFn:
        def schedule_monitoring(self):
            return 4

    assert schedule_monitoring(WithFn()) == 4
    assert schedule_monitoring(object()) == 0  # sem a função, nada a fazer
