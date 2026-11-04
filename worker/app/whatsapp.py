"""Aviso no WhatsApp da equipe (SOS). Provedor escolhido por STAFF_WHATSAPP_PROVIDER:
  - callmebot: grátis para o número da própria pessoa (CALLMEBOT_APIKEY);
  - zapi: Z-API (ZAPI_INSTANCE, ZAPI_TOKEN, ZAPI_CLIENT_TOKEN).
Sem configuração nada é enviado (devolve False). Nunca levanta exceção e nunca registra número, chave ou texto."""

import logging
import os
import re
import ssl

import httpx

log = logging.getLogger("sentinela.whatsapp")
MAX_CHARS = 3500


def _digits(value: str) -> str:
    return re.sub(r"\D", "", value or "")


def send_whatsapp(text: str, transport: httpx.BaseTransport | None = None) -> bool:
    provider = (os.environ.get("STAFF_WHATSAPP_PROVIDER") or "").strip().lower()
    to = _digits(os.environ.get("STAFF_WHATSAPP_TO", ""))
    if not provider or not to or not text:
        return False
    body = text[:MAX_CHARS]
    try:
        with httpx.Client(timeout=15, verify=ssl.create_default_context(), transport=transport) as client:
            if provider == "callmebot":
                key = os.environ.get("CALLMEBOT_APIKEY")
                if not key:
                    return False
                r = client.get("https://api.callmebot.com/whatsapp.php", params={"phone": to, "text": body, "apikey": key})
            elif provider == "zapi":
                inst, tok, client_tok = (os.environ.get(k) for k in ("ZAPI_INSTANCE", "ZAPI_TOKEN", "ZAPI_CLIENT_TOKEN"))
                if not (inst and tok and client_tok):
                    return False
                r = client.post(
                    f"https://api.z-api.io/instances/{inst}/token/{tok}/send-text",
                    headers={"Client-Token": client_tok},
                    json={"phone": to, "message": body},
                )
            else:
                log.warning("provedor de WhatsApp desconhecido")
                return False
        if r.status_code >= 300:
            log.warning("WhatsApp recusado pelo provedor (HTTP %s)", r.status_code)
            return False
        return True
    except httpx.HTTPError:
        log.warning("falha de rede ao enviar WhatsApp")
        return False
