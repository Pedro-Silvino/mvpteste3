"""Cliente monitorado (E3, D53): foto mensal só com consultas públicas, comparação com a foto anterior e e-mail.

Alerta só quando algo muda (e sem repetir o mesmo problema: quem decide é o banco, em monitor_record_run).
Sem leitura, "sem dado" nunca é piora. Nada aqui varre portas."""

import hashlib
from collections.abc import Callable
from html import escape

from app.scans.external import _txt, run_external_scan

CHANGE_TEXT = {
    "spf_removed": "O registro SPF (lista de quem pode enviar e-mail pelo domínio) deixou de existir.",
    "spf_weakened": "O registro SPF mudou e deixou de proteger como antes.",
    "spf_changed": "O registro SPF foi alterado. Confirme com a TI que a mudança foi intencional.",
    "dmarc_removed": "O registro DMARC (o que fazer com e-mail falso do domínio) deixou de existir.",
    "dmarc_weakened": "O registro DMARC mudou e deixou de proteger como antes.",
    "dmarc_changed": "O registro DMARC foi alterado. Confirme com a TI que a mudança foi intencional.",
    "dkim_removed": "Não encontramos mais a assinatura DKIM (selo que prova que o e-mail saiu do domínio).",
    "https_redirect_lost": "O site deixou de redirecionar o endereço comum (http) para o endereço seguro (https).",
    "cert_expiring": "O certificado do site está perto de vencer. Peça a renovação antes que o site mostre aviso de erro.",
    "cert_failed": "O certificado do site está vencido ou não pôde ser validado.",
}

CHECK_LABEL = {
    "X01": "E-mail com SPF",
    "X02": "E-mail com DMARC",
    "X03": "E-mail com DKIM",
    "X04": "Certificado do site",
    "X05": "Redirecionamento para HTTPS",
    "X06": "Cabeçalhos de segurança da página inicial",
}
STATUS_LABEL = {"ok": "Em ordem", "parcial": "Atenção", "falha": "Problema", "sem_dado": "Sem leitura"}

SCOPE = "Hoje são 6 checagens públicas (SPF, DKIM, DMARC, certificado do site, HTTPS e cabeçalhos da página inicial). Nada além desses 6 pontos é verificado."
FOOTER = "Retrato na data da checagem. Não substitui análise jurídica nem garante aceitação ou indenização por seguradora. A DataDops não é corretora nem seguradora."


# ---------------------------------------------------------------- foto
def record_fingerprint(txts: list[str], prefix: str) -> str | None:
    """Hash curto do registro (SPF ou DMARC) para saber se foi alterado; None se não existe."""
    for t in txts:
        t = t.strip()
        if t.lower().replace(" ", "").startswith(prefix.replace(" ", "")):
            return hashlib.sha256(" ".join(t.lower().split()).encode()).hexdigest()[:16]  # maiúscula e espaço não contam como mudança
    return None


def take_snapshot(
    domain: str,
    scan_fn: Callable[[str], dict[str, str]] = run_external_scan,
    txt_fn: Callable[[str], list[str]] = _txt,
) -> dict:
    return {
        "checks": scan_fn(domain),
        "fp": {
            "spf": record_fingerprint(txt_fn(domain), "v=spf1"),
            "dmarc": record_fingerprint(txt_fn(f"_dmarc.{domain}"), "v=dmarc1"),
        },
    }


# ---------------------------------------------------------------- o que mudou
def detect_changes(prev: dict | None, cur: dict) -> list[str]:
    """Problemas presentes agora. Os de ESTADO (certificado) valem sempre; os de MUDANÇA só existem com foto anterior.
    'sem_dado' em qualquer lado nunca vira piora (o DKIM só chega a 'sem_dado' quando não acha o seletor)."""
    c = cur["checks"]
    present: list[str] = []
    if prev:
        p = prev["checks"]
        pf, cf = prev.get("fp", {}), cur.get("fp", {})
        for cid, key, name in (("X01", "spf", "spf"), ("X02", "dmarc", "dmarc")):
            if p.get(cid) == "ok" and c.get(cid) == "falha":
                present.append(f"{name}_removed" if cf.get(key) is None else f"{name}_weakened")
            elif pf.get(key) and cf.get(key) and pf[key] != cf[key]:
                present.append(f"{name}_changed")
        if p.get("X03") == "ok" and c.get("X03") == "sem_dado":
            present.append("dkim_removed")
        if p.get("X05") == "ok" and c.get("X05") == "falha":
            present.append("https_redirect_lost")
    if c.get("X04") == "parcial":
        present.append("cert_expiring")
    elif c.get("X04") == "falha":
        present.append("cert_failed")
    return present


# ---------------------------------------------------------------- e-mail
def report_email(domain: str, checks: dict[str, str], alerts: list[str], stop_url: str | None) -> tuple[str, str]:
    rows = "".join(
        f"<tr><td>{escape(CHECK_LABEL[cid])}</td><td>{escape(STATUS_LABEL.get(checks.get(cid, 'sem_dado'), 'Sem leitura'))}</td></tr>" for cid in CHECK_LABEL
    )
    changes = "".join(f"<li>{escape(CHANGE_TEXT[a])}</li>" for a in alerts if a in CHANGE_TEXT)
    stop = f'<p><a href="{escape(stop_url)}">Parar de receber estes e-mails</a></p>' if stop_url else ""
    changes_block = f"<p><b>O que mudou:</b></p><ul>{changes}</ul>" if changes else "<p>Nenhuma mudança desde a última checagem.</p>"
    html = (
        f"<p>Relatório mensal do Sentinela para <b>{escape(domain)}</b>.</p><table>{rows}</table>{changes_block}"
        f"<p>{escape(SCOPE)}</p><p>{escape(FOOTER)}</p>{stop}"
    )
    subject = "Sentinela: algo mudou na checagem do mês" if changes else "Sentinela: relatório mensal"
    return subject, html


def notifications_for(
    target: dict, owner_email: str | None, new_alerts: list[str], send_report: bool, first_run: bool, app_origin: str
) -> list[dict]:
    """Quem recebe o quê. Parceiro sempre recebe os alertas; o relatório vai ao cliente só no envio direto.
    Para o cliente só sai e-mail com link de parar (sem origem do app ou sem assinatura, nada vai)."""
    if target.get("status") != "ativo":
        return []
    domain = target.get("domain") or "domínio não informado"
    client_mail = target.get("contact_email")
    stop_url = f"{app_origin.rstrip('/')}/parar/{target['client_org']}/{target['stop_sig']}" if app_origin and target.get("stop_sig") and target.get("client_org") else None
    direct = target.get("report_mode") == "direto"
    can_mail_client = bool(client_mail and stop_url)
    alerts = [] if first_run else [a for a in new_alerts if a in CHANGE_TEXT]
    checks = target.get("checks") or {}
    out: list[dict] = []

    def add(to: str | None, kind: str, with_stop: bool) -> None:
        if not to:
            return
        subject, html = report_email(domain, checks, alerts, stop_url if with_stop else None)
        if kind == "alert":
            subject = "Sentinela: algo mudou na checagem do mês"
        out.append({"to": to, "kind": kind, "subject": subject, "html": html})

    if send_report:
        if direct and can_mail_client:
            add(client_mail, "report", True)
        elif not direct:
            add(owner_email, "report", False)
    if alerts:
        add(owner_email, "alert", False)
        if direct and can_mail_client:
            add(client_mail, "alert", True)
    return out
