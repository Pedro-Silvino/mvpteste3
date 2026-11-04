"""Aviso do SOS no WhatsApp da equipe: envio por provedor configurável e mensagem completa do chamado."""

import httpx

from app.notifications.sos import sos_message
from app.runner import process_one
from app.whatsapp import send_whatsapp

ORG = "11111111-1111-1111-1111-111111111111"
INC = "abcd1234-0000-0000-0000-000000000000"


def _clear(monkeypatch):
    for k in ("STAFF_WHATSAPP_PROVIDER", "STAFF_WHATSAPP_TO", "CALLMEBOT_APIKEY", "ZAPI_INSTANCE", "ZAPI_TOKEN", "ZAPI_CLIENT_TOKEN"):
        monkeypatch.delenv(k, raising=False)


def test_nothing_is_sent_without_configuration(monkeypatch):
    _clear(monkeypatch)

    def boom(request):
        raise AssertionError("não deveria chamar ninguém")

    assert send_whatsapp("oi", transport=httpx.MockTransport(boom)) is False


def test_callmebot_sends_phone_text_and_key(monkeypatch):
    _clear(monkeypatch)
    monkeypatch.setenv("STAFF_WHATSAPP_PROVIDER", "callmebot")
    monkeypatch.setenv("STAFF_WHATSAPP_TO", "+55 11 99999-0000")
    monkeypatch.setenv("CALLMEBOT_APIKEY", "k123")
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = request.url
        return httpx.Response(200, text="ok")

    assert send_whatsapp("Chamado SOS", transport=httpx.MockTransport(handler)) is True
    q = dict(seen["url"].params)
    assert q["phone"] == "5511999990000" and q["apikey"] == "k123" and q["text"] == "Chamado SOS"


def test_zapi_posts_the_message_with_client_token(monkeypatch):
    _clear(monkeypatch)
    monkeypatch.setenv("STAFF_WHATSAPP_PROVIDER", "zapi")
    monkeypatch.setenv("STAFF_WHATSAPP_TO", "5511999990000")
    monkeypatch.setenv("ZAPI_INSTANCE", "inst1")
    monkeypatch.setenv("ZAPI_TOKEN", "tok1")
    monkeypatch.setenv("ZAPI_CLIENT_TOKEN", "cli1")
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"], seen["headers"], seen["body"] = str(request.url), request.headers, request.read()
        return httpx.Response(200, json={"zaapId": "x"})

    assert send_whatsapp("Chamado SOS", transport=httpx.MockTransport(handler)) is True
    assert "/instances/inst1/token/tok1/send-text" in seen["url"]
    assert seen["headers"]["client-token"] == "cli1"
    assert b"5511999990000" in seen["body"] and b"Chamado SOS" in seen["body"]


def test_provider_failure_returns_false_without_raising(monkeypatch):
    _clear(monkeypatch)
    monkeypatch.setenv("STAFF_WHATSAPP_PROVIDER", "callmebot")
    monkeypatch.setenv("STAFF_WHATSAPP_TO", "5511999990000")
    monkeypatch.setenv("CALLMEBOT_APIKEY", "k")
    assert send_whatsapp("x", transport=httpx.MockTransport(lambda r: httpx.Response(500))) is False

    def network(request):
        raise httpx.ConnectError("down")

    assert send_whatsapp("x", transport=httpx.MockTransport(network)) is False


def test_message_has_everything_the_team_needs():
    msg = sos_message(
        {"id": INC, "description": "Tipo: Arquivos criptografados\nQuando: Agora", "created_at": "2026-11-04T12:30:00+00:00"},
        {"name": "Empresa X", "domain": "empresa.com.br", "plan": "pro"},
        "https://app.exemplo.com",
    )
    assert "SOS" in msg and "abcd1234" in msg
    assert "empresa.com.br" in msg and "Empresa X" in msg
    assert "Arquivos criptografados" in msg
    assert "https://app.exemplo.com/staff" in msg


def test_only_incident_response_is_called_sos():
    org = {"name": "Empresa X", "domain": "empresa.com.br", "plan": "pro"}
    sos = sos_message({"id": INC, "description": "Serviço: Resposta a incidentes\nTipo: Golpe", "created_at": ""}, org, "")
    other = sos_message({"id": INC, "description": "Serviço: Treinamento\nContato: Ana", "created_at": ""}, org, "")
    assert "🚨 SOS" in sos
    assert "SOS" not in other and "Solicitação" in other and "Treinamento" in other


def test_message_is_trimmed_to_a_safe_size():
    msg = sos_message({"id": INC, "description": "x" * 5000, "created_at": ""}, {"name": "A", "domain": "a.com", "plan": "express"}, "")
    assert len(msg) <= 3500


class SosDb:
    def __init__(self, with_incident=True):
        self.job = {"id": "j10", "org_id": ORG, "assessment_id": None, "kind": "aviso", "attempts": 1,
                    "payload": {"tipo": "sos", "chamado": "abcd1234", **({"incident_id": INC} if with_incident else {})}}
        self.finished = []

    def claim_job(self):
        j, self.job = self.job, None
        return j

    def org_domain(self, org_id):
        return "empresa.com.br"

    def org_profile(self, org_id):
        return {"name": "Empresa X", "domain": "empresa.com.br", "cnpj": None, "plan": "pro"}

    def incident(self, incident_id):
        return {"id": incident_id, "description": "Tipo: Ransomware", "created_at": "2026-11-04T12:30:00+00:00"}

    def finish_job(self, job_id, status, error=None):
        self.finished.append((job_id, status, error))


def test_sos_job_sends_the_full_message_to_whatsapp_and_the_short_one_by_email(monkeypatch):
    emails, zaps = [], []
    monkeypatch.setenv("STAFF_ALERT_EMAIL", "equipe@datadops.com.br")
    monkeypatch.setattr("app.runner.send_email", lambda to, subject, html, **kw: emails.append(html) or True)
    monkeypatch.setattr("app.runner.send_whatsapp", lambda text, **kw: zaps.append(text) or True)
    db = SosDb()
    process_one(db)
    assert "Ransomware" in zaps[0] and "empresa.com.br" in zaps[0]
    assert "Ransomware" not in emails[0]  # o e-mail continua só com o número do chamado
    assert db.finished == [("j10", "ok", None)]


def test_sos_job_without_incident_id_skips_whatsapp(monkeypatch):
    monkeypatch.delenv("STAFF_ALERT_EMAIL", raising=False)
    monkeypatch.setattr("app.runner.send_whatsapp", lambda *a, **kw: (_ for _ in ()).throw(AssertionError("sem incidente")))
    db = SosDb(with_incident=False)
    process_one(db)
    assert db.finished == [("j10", "ok", None)]
