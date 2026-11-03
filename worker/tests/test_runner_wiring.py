import hashlib
from datetime import datetime

import pytest

from app import runner
from app.notifications.webhooks import Alert
from app.runner import process_one

CHECKS_OK = {"X01": "ok", "X02": "ok"}
SCAN_JOB = {"id": "j1", "org_id": "o1", "assessment_id": "a1", "kind": "scan_externo", "attempts": 1}
TARGETS = [{"type": "slack", "url": "https://hooks.slack.com/services/T000/B000/XXXX"}]


class FakeDb:
    def __init__(self, job, authorized=False, previous=None, owner="dono@empresa.com.br"):
        self.job, self.authorized, self.previous, self.owner = job, authorized, previous, owner
        self.saved, self.alerts, self.finished, self.assessment_updates = [], [], [], []

    def claim_job(self):
        j, self.job = self.job, None
        return j

    def org_domain(self, org_id):
        return "exemplo.com.br"

    def save_scan_result(self, **kw):
        self.saved.append(kw)

    def set_external_score(self, a, s):
        self.assessment_updates.append((a, s))

    def finish_job(self, job_id, status, error=None, attempts=None):
        self.finished.append((job_id, status, error))

    def has_active_scan_authorization(self, org_id):
        return self.authorized

    def previous_external_checks(self, org_id):
        return self.previous

    def notification_targets(self, org_id):
        return list(TARGETS)

    def owner_email(self, org_id):
        return self.owner

    def insert_alert(self, org_id, control_id, severity, message):
        self.alerts.append((org_id, severity, message))


@pytest.fixture
def spy(monkeypatch):
    calls = {"ports": [], "dispatch": []}

    async def fake_ports(host, *, authorized, **kw):
        calls["ports"].append((host, authorized))
        return {"ports": {"3389": "aberta", "22": "fechada", "445": "fechada"}, "open": [3389]}

    monkeypatch.setattr(runner, "scan_critical_ports", fake_ports)
    monkeypatch.setattr(runner, "dispatch_alert", lambda alert, targets: calls["dispatch"].append((alert, targets)) or {})
    monkeypatch.setattr(runner, "run_external_scan", lambda d: dict(CHECKS_OK))
    return calls


def test_without_signed_authorization_ports_are_never_scanned(spy):
    db = FakeDb(SCAN_JOB, authorized=False, previous=CHECKS_OK)
    assert process_one(db)
    assert spy["ports"] == []
    assert all(s["module"] != "portas" for s in db.saved)
    assert db.finished == [("j1", "ok", None)]


def test_with_authorization_ports_are_scanned_saved_alerted_and_dispatched(spy):
    db = FakeDb(SCAN_JOB, authorized=True, previous=CHECKS_OK)
    assert process_one(db)
    assert spy["ports"] == [("exemplo.com.br", True)]
    ports = next(s for s in db.saved if s["module"] == "portas")
    assert ports["summary"]["open"] == [3389] and len(ports["sha256"]) == 64 and isinstance(ports["collected_at"], datetime)
    assert db.alerts[0][1] == "critico" and "RDP" in db.alerts[0][2]
    alert, targets = spy["dispatch"][0]
    assert alert.kind == "porta_critica"
    assert TARGETS[0] in targets and {"type": "email", "to": "dono@empresa.com.br"} in targets
    assert db.finished == [("j1", "ok", None)]


def test_closed_ports_do_not_alert(spy, monkeypatch):
    async def closed(host, *, authorized, **kw):
        return {"ports": {"3389": "fechada", "22": "fechada", "445": "fechada"}, "open": []}

    monkeypatch.setattr(runner, "scan_critical_ports", closed)
    db = FakeDb(SCAN_JOB, authorized=True, previous=CHECKS_OK)
    process_one(db)
    assert db.alerts == [] and spy["dispatch"] == []
    assert any(s["module"] == "portas" for s in db.saved)


def test_spf_dmarc_regression_is_dispatched_but_first_scan_is_not(spy, monkeypatch):
    monkeypatch.setattr(runner, "run_external_scan", lambda d: {"X01": "falha", "X02": "falha"})
    db = FakeDb(SCAN_JOB, previous=CHECKS_OK)
    process_one(db)
    assert sorted(a.kind for a, _ in spy["dispatch"]) == ["dmarc_quebrado", "spf_quebrado"]
    assert db.alerts == []  # SPF/DMARC já geram alerta no fluxo mensal; aqui só o aviso externo

    spy["dispatch"].clear()
    first = FakeDb(SCAN_JOB, previous=None)
    process_one(first)
    assert spy["dispatch"] == []  # primeira coleta não é "quebra"


def test_failures_in_ports_or_notifications_never_fail_the_scan_job(spy, monkeypatch):
    async def boom(host, *, authorized, **kw):
        raise OSError("rede")

    monkeypatch.setattr(runner, "scan_critical_ports", boom)
    db = FakeDb(SCAN_JOB, authorized=True, previous=CHECKS_OK)
    assert process_one(db)
    assert db.finished == [("j1", "ok", None)]
    assert db.assessment_updates == [("a1", 100)]

    monkeypatch.setattr(runner, "dispatch_alert", lambda a, t: (_ for _ in ()).throw(RuntimeError("x")))
    monkeypatch.setattr(runner, "scan_critical_ports", lambda h, authorized, **kw: _ok_ports())
    db2 = FakeDb(SCAN_JOB, authorized=True, previous=CHECKS_OK)
    process_one(db2)
    assert db2.finished == [("j1", "ok", None)]


async def _ok_ports():
    return {"ports": {"3389": "aberta"}, "open": [3389]}


def test_fake_db_without_the_new_methods_still_works(monkeypatch):
    class Old:
        def __init__(self):
            self.job = SCAN_JOB
            self.finished = []

        def claim_job(self):
            j, self.job = self.job, None
            return j

        def org_domain(self, o):
            return "exemplo.com.br"

        def save_scan_result(self, **kw):
            pass

        def set_external_score(self, a, s):
            pass

        def finish_job(self, j, s, e=None, attempts=None):
            self.finished.append(s)

    monkeypatch.setattr(runner, "run_external_scan", lambda d: dict(CHECKS_OK))
    old = Old()
    process_one(old)
    assert old.finished == ["ok"]


# ---------------------------------------------------------------- job do dossiê
DOSSIE_JOB = {"id": "abcdef12-0000", "org_id": "o1", "assessment_id": "a1", "kind": "dossie", "attempts": 1}
EVIDENCE = [
    {"id": "v1", "control_id": "C06", "file_name": "politica-backup.pdf", "sha256": "b" * 64, "created_at": "2026-10-01T10:00:00+00:00"},
    {"id": "v2", "control_id": "C01", "file_name": "outro-tema.pdf", "sha256": "c" * 64, "created_at": "2026-10-02T10:00:00+00:00"},
]


class DossierDb:
    def __init__(self, job):
        self.job = job
        self.uploads, self.rows, self.finished = [], [], []

    def claim_job(self):
        j, self.job = self.job, None
        return j

    def finish_job(self, job_id, status, error=None, attempts=None):
        self.finished.append((status, error))

    def latest_agent_summaries(self, org_id):
        return [], None

    def answers(self, assessment_id):
        return {f"C{i:02d}": "sim" for i in range(1, 13)}

    def org_profile(self, org_id):
        return {"name": "Empresa Exemplo Ltda", "domain": "exemplo.com.br"}

    def evidence_rows(self, org_id):
        return EVIDENCE

    def upload_report(self, path, pdf):
        self.uploads.append((path, pdf))

    def save_report_row(self, **kw):
        self.rows.append(kw)

    def mark_assessment_error(self, a):
        raise AssertionError("dossiê não deve marcar o diagnóstico como erro")


def test_dossie_job_generates_uploads_and_registers_pdf_hash(monkeypatch):
    seen = {}

    def fake_pdf(html, footer=None):
        seen["html"] = html
        return b"%PDF-1.4 dossie"

    monkeypatch.setattr(runner, "render_pdf", fake_pdf)
    db = DossierDb(DOSSIE_JOB)
    assert process_one(db)
    path, pdf = db.uploads[0]
    assert path.startswith("o1/dossie/") and path.endswith(".pdf") and "abcdef12" in path
    row = db.rows[0]
    assert row["kind"] == "dossie" and row["org_id"] == "o1" and row["assessment_id"] == "a1"
    assert row["sha256"] == hashlib.sha256(pdf).hexdigest() and row["storage_path"] == path
    assert "politica-backup.pdf" in seen["html"] and "outro-tema.pdf" not in seen["html"] and "Autoavaliado" in seen["html"]
    assert db.finished == [("ok", None)]


def test_dossie_without_assessment_is_an_input_error_not_a_retry(monkeypatch):
    monkeypatch.setattr(runner, "render_pdf", lambda h, f=None: b"%PDF")
    db = DossierDb({**DOSSIE_JOB, "assessment_id": None})
    process_one(db)
    assert db.finished == [("erro", "no_assessment")] and db.uploads == []
