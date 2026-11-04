"""Mensagem do chamado SOS para a equipe (WhatsApp): empresa, plano, o que o cliente respondeu e o atalho do /staff."""

from datetime import datetime, timedelta, timezone

MAX_CHARS = 3500
_BR = timezone(timedelta(hours=-3))  # Brasília, sem horário de verão desde 2019


def _when(iso: str) -> str:
    try:
        return datetime.fromisoformat(iso).astimezone(_BR).strftime("%d/%m/%Y %H:%M")
    except (ValueError, TypeError):
        return "—"


def sos_message(incident: dict, org: dict, app_url: str) -> str:
    chamado = str(incident.get("id", ""))[:8]
    empresa = org.get("name") or org.get("domain") or "empresa sem nome"
    description = str(incident.get("description", "")).strip()
    is_sos = "Serviço: Resposta a incidentes" in description or "Serviço:" not in description  # chamados antigos eram todos SOS
    title = "🚨 SOS SENTINELA" if is_sos else "📩 Solicitação SENTINELA"
    head = [
        f"{title} · chamado {chamado}",
        f"Empresa: {empresa}",
        f"Domínio: {org.get('domain') or '—'}",
        f"Plano: {org.get('plan') or '—'}",
        f"Aberto em: {_when(incident.get('created_at', ''))}",
        "",
        "O que o cliente informou:",
    ]
    link = f"\n\nAbrir no painel: {app_url.rstrip('/')}/staff" if app_url else ""
    text = "\n".join(head) + "\n" + str(incident.get("description", "")).strip() + link
    if len(text) <= MAX_CHARS:
        return text
    keep = MAX_CHARS - len(link) - 1
    return text[:keep] + "…" + link
