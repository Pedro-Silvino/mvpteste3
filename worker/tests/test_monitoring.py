"""Cliente monitorado (E3): só alerta quando algo muda, sem alarme repetido, e-mail com saída, só consultas públicas."""

import hashlib
import re
from pathlib import Path

import pytest

from app import monitoring
from app.monitoring import detect_changes, notifications_for, record_fingerprint, report_email, take_snapshot

ROOT = Path(__file__).resolve().parents[2]
BANNED = [m.group(1).lower() for m in re.finditer(r'^- "(.+)"\s*$', (ROOT / "docs/referencias/frases-proibidas.md").read_text(encoding="utf-8"), re.M)]

OK = {"X01": "ok", "X02": "ok", "X03": "ok", "X04": "ok", "X05": "ok", "X06": "ok"}


def snap(checks=None, spf="aaaa", dmarc="bbbb"):
    return {"checks": {**OK, **(checks or {})}, "fp": {"spf": spf, "dmarc": dmarc}}


# ---------------------------------------------------------------- detecção de mudança
def test_first_run_has_no_change_based_alerts():
    assert detect_changes(None, snap({"X01": "falha"}, spf=None)) == []


def test_nothing_changed_nothing_to_say():
    assert detect_changes(snap(), snap()) == []


def test_spf_removed_weakened_and_altered():
    assert detect_changes(snap(), snap({"X01": "falha"}, spf=None)) == ["spf_removed"]
    assert detect_changes(snap(), snap({"X01": "falha"}, spf="cccc")) == ["spf_weakened"]
    assert detect_changes(snap(), snap(spf="cccc")) == ["spf_changed"]


def test_dmarc_removed_weakened_and_altered():
    assert detect_changes(snap(), snap({"X02": "falha"}, dmarc=None)) == ["dmarc_removed"]
    assert detect_changes(snap(), snap({"X02": "falha"}, dmarc="dddd")) == ["dmarc_weakened"]
    assert detect_changes(snap(), snap(dmarc="dddd")) == ["dmarc_changed"]


def test_dkim_removed_and_https_redirect_lost():
    assert detect_changes(snap(), snap({"X03": "sem_dado"})) == ["dkim_removed"]
    assert detect_changes(snap(), snap({"X05": "falha"})) == ["https_redirect_lost"]


def test_certificate_close_to_expiry_or_failing_is_a_state_alert():
    assert detect_changes(snap(), snap({"X04": "parcial"})) == ["cert_expiring"]
    assert detect_changes(snap(), snap({"X04": "falha"})) == ["cert_failed"]
    assert detect_changes(None, snap({"X04": "parcial"})) == ["cert_expiring"]  # estado: entra na linha de base e não avisa de novo


def test_no_data_is_never_a_worsening():
    # perdeu a leitura (DNS fora do ar, site bloqueou): não acusar piora
    cur = snap({"X01": "sem_dado", "X02": "sem_dado", "X05": "sem_dado", "X04": "sem_dado"}, spf=None, dmarc=None)
    assert detect_changes(snap(), cur) == []


def test_improvements_do_not_alert():
    prev = snap({"X01": "falha", "X05": "falha"}, spf=None)
    assert detect_changes(prev, snap()) == []


def test_a_problem_that_was_already_broken_is_not_a_new_change():
    broken = snap({"X01": "falha", "X05": "falha"}, spf=None)
    assert detect_changes(broken, broken) == []


# ---------------------------------------------------------------- foto: só consultas públicas
def test_record_fingerprint_is_a_stable_short_hash_and_none_when_absent():
    txts = ["v=spf1 include:x.example -all", "outro texto"]
    assert record_fingerprint(txts, "v=spf1") == hashlib.sha256(b"v=spf1 include:x.example -all").hexdigest()[:16]
    assert record_fingerprint(txts, "v=dmarc1") is None
    assert record_fingerprint(["V=SPF1 a -all"], "v=spf1") == record_fingerprint(["v=spf1 a -all"], "v=spf1")


def test_take_snapshot_uses_only_the_injected_public_lookups():
    calls = []

    def scan(domain):
        calls.append(("scan", domain))
        return dict(OK)

    def txt(name):
        calls.append(("txt", name))
        return ["v=spf1 -all"] if name == "empresa.example" else ["v=DMARC1; p=reject"]

    s = take_snapshot("empresa.example", scan_fn=scan, txt_fn=txt)
    assert s["checks"] == OK and s["fp"]["spf"] and s["fp"]["dmarc"]
    assert ("txt", "_dmarc.empresa.example") in calls and ("scan", "empresa.example") in calls


def test_monitoring_module_never_touches_the_active_port_scan():
    src = (ROOT / "worker/app/monitoring.py").read_text(encoding="utf-8")
    assert "app.scans.asm" not in src and "scan_ativo" not in src and "scan_ports" not in src and "socket" not in src


# ---------------------------------------------------------------- quem recebe o quê
TARGET = {"client_org": "c-1", "status": "ativo", "report_mode": "parceiro", "contact_email": "cliente@exemplo.test", "domain": "empresa.example", "stop_sig": "abc"}


def test_partner_mode_sends_the_report_only_to_the_partner():
    out = notifications_for(TARGET, "parceiro@exemplo.test", new_alerts=[], send_report=True, first_run=False, app_origin="https://app.test")
    assert [(m["to"], m["kind"]) for m in out] == [("parceiro@exemplo.test", "report")]


def test_direct_mode_sends_the_report_to_the_client_with_a_way_to_stop():
    out = notifications_for({**TARGET, "report_mode": "direto"}, "parceiro@exemplo.test", [], True, False, "https://app.test")
    assert [(m["to"], m["kind"]) for m in out] == [("cliente@exemplo.test", "report")]
    assert "https://app.test/parar/" in out[0]["html"] and "abc" in out[0]["html"]


def test_no_alert_means_no_alert_email_even_though_the_monthly_report_goes():
    out = notifications_for(TARGET, "p@x.test", [], True, False, "https://app.test")
    assert all(m["kind"] == "report" for m in out)


def test_new_alerts_go_to_the_partner_and_in_direct_mode_also_to_the_client():
    out = notifications_for({**TARGET, "report_mode": "direto"}, "p@x.test", ["spf_removed"], False, False, "https://app.test")
    assert sorted((m["to"], m["kind"]) for m in out) == [("cliente@exemplo.test", "alert"), ("p@x.test", "alert")]
    only_partner = notifications_for(TARGET, "p@x.test", ["spf_removed"], False, False, "https://app.test")
    assert [m["to"] for m in only_partner] == ["p@x.test"]


def test_first_run_is_a_baseline_without_alert_emails():
    out = notifications_for(TARGET, "p@x.test", ["cert_expiring"], True, True, "https://app.test")
    assert [m["kind"] for m in out] == ["report"]


def test_stopped_or_paused_clients_receive_nothing():
    for status in ("parado", "pausado", "none"):
        assert notifications_for({**TARGET, "status": status}, "p@x.test", ["spf_removed"], True, False, "https://app.test") == []


def test_without_a_stop_link_nothing_goes_to_the_client():
    out = notifications_for({**TARGET, "report_mode": "direto"}, "p@x.test", ["spf_removed"], True, False, "")
    assert all(m["to"] != "cliente@exemplo.test" for m in out)
    out = notifications_for({**TARGET, "report_mode": "direto", "stop_sig": None}, "p@x.test", ["spf_removed"], True, False, "https://app.test")
    assert all(m["to"] != "cliente@exemplo.test" for m in out)


def test_a_client_without_an_email_receives_nothing_but_the_partner_still_does():
    out = notifications_for({**TARGET, "report_mode": "direto", "contact_email": None}, "p@x.test", ["spf_removed"], True, False, "https://app.test")
    assert {m["to"] for m in out} == {"p@x.test"}


# ---------------------------------------------------------------- texto
@pytest.mark.parametrize("fp", sorted(monitoring.CHANGE_TEXT))
def test_every_change_has_a_plain_text_without_forbidden_phrases(fp):
    text = monitoring.CHANGE_TEXT[fp].lower()
    assert text and not any(b in text for b in BANNED if b != "certificado")  # "certificado" do site é termo técnico, não o selo


def test_report_email_states_the_honest_scope_and_escapes_the_domain():
    subject, html = report_email("<b>x</b>.example", OK, ["spf_removed"], "https://app.test/parar/c/s")
    low = html.lower()
    assert "&lt;b&gt;" in html and "<b>x</b>" not in html
    assert "6 checagens públicas" in html or "6 verificações públicas" in html
    assert "varredura completa" not in low and "teste de intrusão" not in low
    assert "parar de receber" in low and "https://app.test/parar/c/s" in html
    assert "retrato na data da checagem" in low
    assert not any(b in low for b in BANNED if b != "certificado")
    assert subject
