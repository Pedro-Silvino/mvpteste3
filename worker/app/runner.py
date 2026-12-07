"""Loop de jobs: pega um job pendente, executa e grava o resultado."""

import asyncio
import hashlib
import os
from html import escape
import logging
import threading
import time
from collections.abc import Callable
from datetime import UTC, date, datetime
from typing import Protocol

from app.engine.mapping import scan_control_status
from app.engine.scoring import compute_control_results, score
from app.engine.diff import diff_results, external_changes
from app.evidence import MAX_BYTES as EVIDENCE_MAX_BYTES, detect_mime, path_belongs_to
from app.documents import DOC_FOOTER, build_document_context, render_document_html
from app.mailer import send_email
from app.monitoring import detect_changes, notifications_for, take_snapshot
from app.notifications.sos import sos_message
from app.whatsapp import send_whatsapp
from app.report import build_context, build_monthly_context, render_html, render_monthly_html, render_pdf, warm_up
from app.notifications.webhooks import detect_alerts, dispatch as dispatch_alert
from app.reports.cyber_insurance import build_dossier_context, generate_dossier, items_from_evidence
from app.scans.asm import scan_critical_ports
from app.scans.external import (
    build_summary,
    canonical_sha256,
    run_external_scan,
    valid_domain,
)

log = logging.getLogger("sentinela.runner")
MAX_ATTEMPTS = 3
COLLECTOR_VERSION = "external-1.0"
PORTS_VERSION = "asm-1.0"


class Db(Protocol):
    def claim_job(self) -> dict | None: ...
    def org_domain(self, org_id: str) -> str | None: ...
    def incident(self, incident_id: str) -> dict | None: ...
    def save_scan_result(self, **kw) -> None: ...
    def set_external_score(self, assessment_id: str, score: int | None) -> None: ...
    def finish_job(self, job_id: str, status: str, error: str | None = None) -> None: ...
    def answers(self, assessment_id: str) -> dict[str, str]: ...
    def latest_external_summary(self, org_id: str) -> dict | None: ...
    def save_control_results(self, assessment_id: str, rows: list[dict]) -> None: ...
    def complete_assessment(self, assessment_id: str, score: int) -> None: ...
    def upload_report(self, path: str, pdf: bytes) -> None: ...
    def save_report_row(self, **kw) -> None: ...
    def has_report(self, assessment_id: str, path: str) -> bool: ...
    def mark_assessment_error(self, assessment_id: str) -> None: ...
    def requeue_stale_jobs(self) -> None: ...
    def latest_agent_summaries(self, org_id: str) -> tuple[list[dict], dict | None]: ...
    def previous_results(self, org_id: str, current_assessment: str) -> tuple[list[dict], int | None]: ...
    def previous_external_checks(self, org_id: str) -> dict | None: ...
    def insert_alert(self, org_id: str, control_id: str | None, severity: str, message: str) -> None: ...
    def owner_email(self, org_id: str) -> str | None: ...
    def org_profile(self, org_id: str) -> dict | None: ...
    def next_document_version(self, org_id: str, kind: str) -> int: ...
    def upload_document(self, path: str, pdf: bytes) -> None: ...
    def save_document_row(self, **kw) -> None: ...
    def download_evidence(self, path: str) -> bytes | None: ...
    def delete_evidence_object(self, path: str) -> None: ...
    def save_evidence_row(self, **kw) -> None: ...
    def has_active_scan_authorization(self, org_id: str) -> bool: ...
    def notification_targets(self, org_id: str) -> list[dict]: ...
    def evidence_rows(self, org_id: str) -> list[dict]: ...
    def monitor_target(self, client_org: str) -> dict: ...
    def monitor_snapshot(self, client_org: str) -> dict | None: ...
    def monitor_record_run(self, client_org: str, snapshot: dict, present: list[str], summary: dict) -> dict: ...


def _scan_externo(db: Db, job: dict) -> None:
    domain = db.org_domain(job["org_id"])
    if not domain or not valid_domain(domain):
        raise ValueError("invalid_domain")
    prev_checks = _previous_checks(db, job["org_id"])
    checks = run_external_scan(domain)
    summary = build_summary(domain, checks, date.today().isoformat())
    db.save_scan_result(
        org_id=job["org_id"],
        assessment_id=job["assessment_id"],
        module="externo",
        collector_version=COLLECTOR_VERSION,
        summary=summary,
        sha256=canonical_sha256(summary),
        collected_at=datetime.now(UTC),
    )
    if job.get("assessment_id"):
        db.set_external_score(job["assessment_id"], summary["score"])
    _active_scan_and_notify(db, job["org_id"], domain, job.get("assessment_id"), checks, prev_checks)


def _previous_checks(db: Db, org_id: str) -> dict | None:
    try:
        return db.previous_external_checks(org_id)  # lido antes de gravar o scan novo
    except Exception:  # noqa: BLE001 - sem histórico, só não há comparação
        return None


def _active_scan_and_notify(db: Db, org_id: str, domain: str, asmt: str | None, checks: dict, prev_checks: dict | None) -> None:
    """Depois do scan público: verificação das portas críticas (SÓ com autorização scan_ativo assinada, CLAUDE.md §4.10)
    e avisos imediatos (Slack, Teams, e-mail). Porta aberta vira alerta crítico no painel. SPF/DMARC só avisam quando
    pioraram em relação à coleta anterior (a primeira coleta não é "quebra"). Nunca derruba o job: é um extra."""
    try:
        ports = None
        if db.has_active_scan_authorization(org_id):
            ports = asyncio.run(scan_critical_ports(domain, authorized=True))
            if ports["ports"]:
                db.save_scan_result(org_id=org_id, assessment_id=asmt, module="portas", collector_version=PORTS_VERSION,
                                    summary=ports, sha256=canonical_sha256(ports), collected_at=datetime.now(UTC))
        alerts = detect_alerts(domain, ports, checks, prev_checks)
        if prev_checks is None:
            alerts = [a for a in alerts if a.kind == "porta_critica"]
        if not alerts:
            return
        targets = list(db.notification_targets(org_id))
        if owner := db.owner_email(org_id):
            targets.append({"type": "email", "to": owner})
        for a in alerts:
            if a.kind == "porta_critica":
                db.insert_alert(org_id, None, "critico", f"Porta crítica aberta na internet em {domain}: {a.detail}. Acesso remoto exposto é uma das portas de entrada mais usadas em invasões.")
            dispatch_alert(a, targets)
    except Exception:  # noqa: BLE001
        log.exception("falha na verificação de portas ou nos avisos")


def _publish(db: Db, org_id: str, asmt: str, path: str, pdf: bytes, kind: str = "express") -> None:
    db.upload_report(path, pdf)
    db.save_report_row(org_id=org_id, assessment_id=asmt, kind=kind, storage_path=path,
                       sha256=hashlib.sha256(pdf).hexdigest())


def _processar_completo(db: Db, job: dict) -> None:
    """Respostas do Express + o que o coletor viu (o scan manda mais que a resposta, divergência marcada)."""
    org_id, asmt = job["org_id"], job["assessment_id"]
    devices, m365 = db.latest_agent_summaries(org_id)
    results = compute_control_results(db.answers(asmt), scan_control_status(devices, m365))
    external = db.latest_external_summary(org_id)
    domain = db.org_domain(org_id) or ""
    pdf = render_pdf(render_html(build_context(domain, results, external, date.today(), completo=True)))
    db.save_control_results(asmt, results)
    _publish(db, org_id, asmt, f"{org_id}/{asmt}/completo.pdf", pdf, kind="completo")
    db.complete_assessment(asmt, score(results))


def _external_for_report(db: Db, org_id: str, asmt: str | None) -> dict | None:
    """O relatório nunca sai sem a checagem pública. Se ela ainda não existe (o job de scan está na fila, ou falhou e voltou),
    faz agora, no mesmo caminho do job de scan. Domínio inválido ou falha de rede não travam a nota: segue sem a parte externa."""
    external = db.latest_external_summary(org_id)
    if external is not None:
        return external
    try:
        _scan_externo(db, {"org_id": org_id, "assessment_id": asmt})
    except Exception:  # noqa: BLE001 - a nota não depende do scan; o painel mostra "sem leitura"
        log.exception("não consegui fazer a checagem pública antes do relatório")
        return None
    return db.latest_external_summary(org_id)


def _processar(db: Db, job: dict) -> None:
    if (job.get("payload") or {}).get("completo"):
        return _processar_completo(db, job)
    """Em duas etapas, para a pessoa ver o resultado o mais cedo possível:
    1) nota + PDF grátis -> assessment 'concluido' (a tela de resultado já abre);
    2) PDF completo (lacunas + como resolver) -> aparece no painel logo depois.
    Cada etapa só roda se ainda não foi feita, então uma nova tentativa do job não duplica nada."""
    org_id, asmt = job["org_id"], job["assessment_id"]
    results = compute_control_results(db.answers(asmt))
    external = _external_for_report(db, org_id, asmt)
    domain = db.org_domain(org_id) or ""
    today = date.today()
    free_path = f"{org_id}/{asmt}/express.pdf"
    full_path = f"{org_id}/{asmt}/express-completo.pdf"

    if not db.has_report(asmt, free_path):
        pdf = render_pdf(render_html(build_context(domain, results, external, today)))
        db.save_control_results(asmt, results)
        _publish(db, org_id, asmt, free_path, pdf)
    db.complete_assessment(asmt, score(results))  # libera /resultado

    if not db.has_report(asmt, full_path):
        pdf = render_pdf(render_html(build_context(domain, results, external, today, completo=True)))
        _publish(db, org_id, asmt, full_path, pdf)


def _documento(db: Db, job: dict) -> None:
    """Gera um documento pedido no painel (política, plano de incidente ou designação) e registra o hash."""
    org_id = job["org_id"]
    payload = job.get("payload") or {}
    kind = payload.get("document")
    responsavel = (payload.get("responsavel") or "").strip()
    if kind == "designacao" and not responsavel:
        raise ValueError("responsavel_required")
    profile = db.org_profile(org_id) or {}
    # o nome provisório é o próprio domínio: nesse caso o documento usa o domínio como nome da empresa
    empresa = profile.get("name") or profile.get("domain") or ""
    version = db.next_document_version(org_id, kind)
    ctx = build_document_context(kind, empresa, profile.get("cnpj"), responsavel, version, date.today())  # valida o tipo
    pdf = render_pdf(render_document_html(kind, ctx), DOC_FOOTER)
    path = f"{org_id}/{kind}-v{version}.pdf"
    db.upload_document(path, pdf)
    db.save_document_row(org_id=org_id, kind=kind, version=version, storage_path=path, sha256=hashlib.sha256(pdf).hexdigest())


def _evidencia(db: Db, job: dict) -> None:
    """Arquivo que o cliente subiu: o worker lê do bucket, confere tipo real e tamanho, calcula o SHA-256 e só então
    grava a linha. Arquivo inválido é apagado do bucket (não fica órfão)."""
    org_id = job["org_id"]
    p = job.get("payload") or {}
    path, control = p.get("path") or "", p.get("control") or ""
    if not path_belongs_to(path, org_id, control):
        raise ValueError("invalid_path")
    data = db.download_evidence(path)
    if data is None:
        raise ValueError("file_not_found")
    mime = detect_mime(data)
    if not data or len(data) > EVIDENCE_MAX_BYTES or mime is None:
        db.delete_evidence_object(path)
        raise ValueError("invalid_file")
    db.save_evidence_row(
        org_id=org_id, control_id=control, storage_path=path,
        file_name=(p.get("file_name") or "arquivo")[:120], mime=mime, size_bytes=len(data),
        sha256=hashlib.sha256(data).hexdigest(), uploaded_by=p.get("uploaded_by"),
    )


def _aviso(db: Db, job: dict) -> None:
    """SOS aberto: e-mail curto para a equipe (domínio e número do chamado) e, quando houver provedor configurado,
    a mensagem COMPLETA no WhatsApp da equipe (o que o cliente respondeu). Falha de um canal não derruba o outro."""
    p = job.get("payload") or {}
    if p.get("tipo") != "sos":
        return
    domain = db.org_domain(job["org_id"]) or "empresa sem domínio"
    to = os.environ.get("STAFF_ALERT_EMAIL")
    if to:
        chamado = escape(str(p.get("chamado", "")))
        send_email(
            to, f"SOS Sentinela: {domain}",
            f"<p>Chamado SOS <b>{chamado}</b> aberto por {escape(domain)}.</p><p>Detalhes no /staff do Sentinela.</p>",
        )
    incident_id = p.get("incident_id")
    if incident_id:
        incident = db.incident(incident_id)
        if incident:
            org = db.org_profile(job["org_id"]) or {}
            send_whatsapp(sos_message(incident, org, os.environ.get("APP_ORIGIN", "")))


_LABEL = {"atende": "Atende", "parcial": "Parcial", "nao_atende": "Não atende", "sem_dado": "Sem dado"}


def _mensal(db: Db, job: dict) -> None:
    """Verificação do mês: nova checagem pública, recálculo, comparação com o mês anterior, alertas só quando algo
    PIOROU (comprovadamente), relatório de 1 página e e-mail ao dono quando houver piora."""
    org_id, asmt = job["org_id"], job["assessment_id"]
    domain = db.org_domain(org_id) or ""
    prev_checks = db.previous_external_checks(org_id)  # lido antes de gravar o scan novo
    ext_summary = None
    if valid_domain(domain):
        checks = run_external_scan(domain)
        ext_summary = build_summary(domain, checks, date.today().isoformat())
        db.save_scan_result(org_id=org_id, assessment_id=asmt, module="externo", collector_version=COLLECTOR_VERSION,
                            summary=ext_summary, sha256=canonical_sha256(ext_summary), collected_at=datetime.now(UTC))
        _active_scan_and_notify(db, org_id, domain, asmt, checks, prev_checks)
    devices, m365 = db.latest_agent_summaries(org_id)
    results = compute_control_results(db.answers(asmt), scan_control_status(devices, m365))
    prev_rows, prev_score = db.previous_results(org_id, asmt)
    diff = diff_results(prev_rows, results)
    ext_diff = external_changes(prev_checks, ext_summary["checks"]) if ext_summary else {"worse": [], "better": []}

    from app.engine.scoring import CATALOG, CONTROLS  # noqa: PLC0415 - só nomes legíveis para a mensagem

    ext_names = {c["id"]: c["nome"] for c in CATALOG["checagens_externas"]}
    lines = []
    for w in diff["worse"]:
        name = CONTROLS[w["control_id"]]["nome"]
        text = f"{name} piorou: de {_LABEL[w['from']]} para {_LABEL[w['to']]}. Avalie com o seu corretor se é preciso comunicar a seguradora."
        db.insert_alert(org_id, w["control_id"], "critico" if w["to"] == "nao_atende" else "atencao", text)
        lines.append(text)
    for w in ext_diff["worse"]:
        text = f"Checagem pública piorou: {ext_names.get(w['check_id'], w['check_id'])} ({w['from']} para {w['to']})."
        db.insert_alert(org_id, None, "atencao", text)
        lines.append(text)

    ctx = build_monthly_context(domain, results, prev_score, diff, ext_diff, date.today())
    pdf = render_pdf(render_monthly_html(ctx))
    db.save_control_results(asmt, results)
    _publish(db, org_id, asmt, f"{org_id}/{asmt}/mensal.pdf", pdf, kind="mensal")
    db.complete_assessment(asmt, score(results))

    if lines and (to := db.owner_email(org_id)):
        items = "".join(f"<li>{escape(ln)}</li>" for ln in lines)
        body = f"<p>A verificação mensal do Sentinela encontrou mudanças em {escape(domain)}:</p><ul>{items}</ul><p>Veja os detalhes no painel.</p>"
        send_email(to, "Sentinela: algo piorou na verificação do mês", body)


def _monitor(db: Db, job: dict) -> None:
    """Cliente monitorado (E3): foto pública do domínio, comparação com a anterior, registro atômico no banco (que decide o que
    é problema NOVO e se o relatório do mês já saiu) e e-mails. Cliente parado ou pausado nem é consultado."""
    client = job["org_id"]
    target = db.monitor_target(client)
    if target.get("status") != "ativo":
        return
    domain = target.get("domain") or ""
    if not valid_domain(domain):
        raise ValueError("invalid_domain")
    prev = db.monitor_snapshot(client)
    cur = take_snapshot(domain)
    present = detect_changes(prev, cur)
    res = db.monitor_record_run(client, cur, present, {"checks": cur["checks"], "changes": present, "date": date.today().isoformat()})
    if res.get("skipped"):
        return
    full = {**target, "client_org": client, "checks": cur["checks"]}
    owner = db.owner_email(target["owner_org"]) if target.get("owner_org") else None
    for m in notifications_for(full, owner, res.get("new") or [], bool(res.get("report_id")), bool(res.get("first_run")), os.environ.get("APP_ORIGIN", "")):
        send_email(m["to"], m["subject"], m["html"])  # falha de e-mail não derruba o job (o relatório já está no banco)


def _dossie(db: Db, job: dict) -> None:
    """Dossiê de ciberseguro: respostas + coletor + evidências do cofre -> PDF em reports (kind 'dossie') com o SHA-256 do arquivo."""
    org_id, asmt = job["org_id"], job.get("assessment_id")
    if not asmt:
        raise ValueError("no_assessment")
    devices, m365 = db.latest_agent_summaries(org_id)
    results = compute_control_results(db.answers(asmt), scan_control_status(devices, m365))
    profile = db.org_profile(org_id) or {}
    domain = profile.get("domain") or ""
    ctx = build_dossier_context(profile.get("name") or domain, domain, results, items_from_evidence(db.evidence_rows(org_id)), date.today())
    out = generate_dossier(ctx, render_pdf)
    path = f"{org_id}/dossie/{date.today().isoformat()}-{out['content_sha256'][:12]}-{job['id'][:8]}.pdf"
    db.upload_report(path, out["pdf"])
    db.save_report_row(org_id=org_id, assessment_id=asmt, kind="dossie", storage_path=path, sha256=out["pdf_sha256"])


def _fail_assessment(db: Db, job: dict) -> None:
    """Job desistiu de vez: o diagnóstico vai para 'erro' (a tela deixa de girar e avisa), em vez de ficar 'processando'.
    O scan externo fica de fora: a nota não depende dele, e a pessoa pode ainda estar respondendo (rascunho)."""
    if job.get("assessment_id") and job["kind"] in ("processar", "mensal"):
        try:
            db.mark_assessment_error(job["assessment_id"])
        except Exception:  # noqa: BLE001
            log.exception("não consegui marcar o diagnóstico como erro")


def process_one(db: Db) -> bool:
    """Processa um job. Devolve False se não havia nenhum pendente."""
    job = db.claim_job()
    if job is None:
        return False
    try:
        if job["kind"] == "scan_externo":
            _scan_externo(db, job)
        elif job["kind"] == "processar":
            _processar(db, job)
        elif job["kind"] == "relatorio":
            _documento(db, job)
        elif job["kind"] == "mensal":
            _mensal(db, job)
        elif job["kind"] == "evidencia":
            _evidencia(db, job)
        elif job["kind"] == "aviso":
            _aviso(db, job)
        elif job["kind"] == "dossie":
            _dossie(db, job)
        elif job["kind"] == "monitor":
            _monitor(db, job)
        else:  # relatorio / mensal chegam nas tarefas T20+; devolve para a fila
            db.finish_job(job["id"], "pendente", "unsupported_kind")
            return True
        db.finish_job(job["id"], "ok")
    except ValueError as e:  # entrada inválida: repetir não adianta
        db.finish_job(job["id"], "erro", str(e))
        _fail_assessment(db, job)
    except Exception:  # noqa: BLE001
        log.exception("job %s failed", job["id"])  # detalhe só no log interno
        status = "erro" if job.get("attempts", 0) >= MAX_ATTEMPTS else "pendente"
        db.finish_job(job["id"], status, "scan_failed")
        if status == "erro":
            _fail_assessment(db, job)
    return True


STALE_CHECK_EVERY = 60  # polls entre verificações de job travado


def concurrency_from_env() -> int:
    """Threads de job (WORKER_CONCURRENCY, 1 a 8; padrão 1). Cada uma mantém o próprio Chromium aberto."""
    raw = os.environ.get("WORKER_CONCURRENCY", "")
    return min(8, max(1, int(raw))) if raw.isdigit() else 1


def run_forever(
    db: Db, idle_seconds: float = 1.0, warm: bool = False, stop: threading.Event | None = None, recover_stuck: bool = True
) -> None:
    if warm:
        try:
            warm_up()
        except Exception:  # noqa: BLE001 - sem aquecimento o PDF só demora um pouco mais
            log.exception("falha ao aquecer o Chromium")
    polls = 0
    while not (stop and stop.is_set()):
        if recover_stuck and polls % STALE_CHECK_EVERY == 0:
            try:
                db.requeue_stale_jobs()  # worker que caiu no meio de um job deixa ele em "rodando"
            except Exception:  # noqa: BLE001
                log.exception("falha ao recuperar jobs travados")
        polls += 1
        try:
            worked = process_one(db)
        except Exception:  # noqa: BLE001 - falha de rede/banco não pode matar o loop
            log.exception("falha ao consultar a fila; tentando de novo")
            worked = False
        if not worked:
            time.sleep(idle_seconds)


def start_workers(
    make_db: Callable[[], Db], concurrency: int = 1, idle_seconds: float = 1.0, warm: bool = False, stop: threading.Event | None = None
) -> list[threading.Thread]:
    """Sobe `concurrency` threads de job, cada uma com o próprio cliente de banco. Só a primeira recupera jobs travados."""
    threads = []
    for n in range(concurrency):
        t = threading.Thread(
            target=run_forever,
            args=(make_db(),),
            kwargs={"idle_seconds": idle_seconds, "warm": warm, "stop": stop, "recover_stuck": n == 0},
            name=f"job-worker-{n}",
            daemon=True,
        )
        t.start()
        threads.append(t)
    return threads
