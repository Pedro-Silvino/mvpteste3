"""POST /ingest: recebe o resumo que o coletor (agente) da empresa envia.

Regras de segurança (CLAUDE.md §4): o token só existe no banco como SHA-256; o payload é validado de forma rígida
(campo desconhecido = recusado, então lista de e-mails, nomes de usuário ou nome de máquina nunca entram); limite
de tamanho e de frequência por token; erro genérico para quem chama, detalhe só no log interno."""

import hashlib
import logging
import os
import re
import time
from collections import defaultdict, deque
from datetime import UTC, datetime
from functools import lru_cache
from typing import Literal

from fastapi import APIRouter, Depends, Header, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, model_validator
from starlette.concurrency import run_in_threadpool

from app.db import SupabaseDb
from app.scans.external import canonical_sha256

log = logging.getLogger("sentinela.ingest")
router = APIRouter()

MAX_BODY_BYTES = 256 * 1024
_TOKEN_RE = re.compile(r"^snt_[a-f0-9]{64}$")


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class WindowsMachine(_Strict):
    os_supported: bool | None
    last_update_days: int | None = Field(ge=0, le=36500)
    av_active: bool | None
    av_age_days: int | None = Field(ge=0, le=36500)
    user_is_local_admin: bool | None
    is_laptop: bool | None
    bitlocker: bool | None


class WindowsSummary(_Strict):
    machine: WindowsMachine


class M365Summary(_Strict):
    users_total: int = Field(ge=0, le=1_000_000)
    users_with_mfa: int = Field(ge=0, le=1_000_000)
    admins_global: int = Field(ge=0, le=1000)
    admins_without_mfa: int = Field(ge=0, le=1000)

    @model_validator(mode="after")
    def _consistent(self):
        if self.users_with_mfa > self.users_total or self.admins_without_mfa > self.admins_global:
            raise ValueError("inconsistent_counts")
        return self


class IngestPayload(_Strict):
    module: Literal["windows", "m365"]
    collector_version: str = Field(pattern=r"^[0-9A-Za-z.\-]{1,20}$")
    collected_at: datetime
    device_ref: str | None = Field(default=None, pattern=r"^[a-f0-9]{16,64}$")  # hash do hostname, nunca o nome
    summary: dict

    @model_validator(mode="after")
    def _summary_matches_module(self):
        if self.module == "windows":
            if self.device_ref is None:
                raise ValueError("device_ref_required")
            self.summary = WindowsSummary.model_validate(self.summary).model_dump()
        else:
            self.summary = M365Summary.model_validate(self.summary).model_dump()
        return self


class RateLimiter:
    """Janela deslizante em memória (uma instância do worker). Chave = id do token."""

    def __init__(self, max_events: int = 10, window_seconds: int = 3600, clock=time.monotonic):
        self.max, self.window, self.clock = max_events, window_seconds, clock
        self.events: dict[str, deque[float]] = defaultdict(deque)

    def blocked(self, key: str) -> bool:
        """Já atingiu o limite na janela atual? Não conta um evento novo."""
        now = self.clock()
        q = self.events[key]
        while q and now - q[0] >= self.window:
            q.popleft()
        if not q:
            del self.events[key]  # endereço que sumiu não ocupa memória
            return False
        return len(q) >= self.max

    def allow(self, key: str) -> bool:
        if self.blocked(key):
            return False
        self.events[key].append(self.clock())
        return True


class HybridLimiter(RateLimiter):
    """RateLimiter que, com RATE_LIMIT_BACKEND=db, conta no banco (funções rate_limit_hit/rate_limit_blocked): o limite
    vale para todas as instâncias do worker e sobrevive a deploy. Sem a variável, ou se o banco falhar, vale a janela em
    memória (por instância): a proteção nunca some e o pedido nunca falha por causa do limitador.
    A chave vai ao banco com hash (IP e token não ficam gravados em claro) e com o nome do limitador como prefixo."""

    def __init__(self, name: str, max_events: int = 10, window_seconds: int = 3600, clock=time.monotonic, db_getter=None):
        super().__init__(max_events, window_seconds, clock)
        self.name = name
        self._db_getter = db_getter

    def _use_db(self) -> bool:
        return os.environ.get("RATE_LIMIT_BACKEND") == "db"

    def _db_key(self, key: str) -> str:
        return f"{self.name}:{hashlib.sha256(key.encode()).hexdigest()[:32]}"

    def _db(self):
        return (self._db_getter or get_db)()

    def blocked(self, key: str) -> bool:
        if self._use_db():
            try:
                return bool(self._db().rate_blocked(self._db_key(key), self.max, self.window))
            except Exception:  # noqa: BLE001 - banco fora do ar: segue com o limite em memória
                log.warning("limite no banco indisponível; usando a janela em memória")
        return super().blocked(key)

    def allow(self, key: str) -> bool:
        if self._use_db():
            try:
                return bool(self._db().rate_hit(self._db_key(key), self.max, self.window))
            except Exception:  # noqa: BLE001
                log.warning("limite no banco indisponível; usando a janela em memória")
        return super().allow(key)


limiter = HybridLimiter("ingest")
# Tentativas com token inválido, por endereço: depois do limite o banco nem é consultado.
AUTH_FAILURES_PER_WINDOW = 20
auth_failures = HybridLimiter("ingest-auth", max_events=AUTH_FAILURES_PER_WINDOW, window_seconds=600)


def _trusted_proxies() -> int:
    """Quantos proxies da nossa infraestrutura ficam entre o cliente e o worker (TRUSTED_PROXY_COUNT, 0 a 5; padrão 1)."""
    raw = os.environ.get("TRUSTED_PROXY_COUNT", "")
    return int(raw) if raw.isdigit() and int(raw) <= 5 else 1


def _client_address(request: Request) -> str:
    """Endereço do cliente para o limite de tentativas.

    Cada proxy nosso acrescenta ao X-Forwarded-For o endereço que ele viu, no fim da lista. Com N proxies confiáveis, o
    cliente real é o N-ésimo valor contado do fim; o que vem antes foi escrito por quem chama e é forjável. Se a lista
    é mais curta que N, o pedido não passou por todos os proxies: o cabeçalho não vale e usamos o endereço da conexão.
    """
    peer = request.client.host if request.client else "unknown"
    count = _trusted_proxies()
    if count == 0:
        return peer
    forwarded = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
    if len(forwarded) < count:
        return peer
    return forwarded[-count]


async def _read_limited(request: Request) -> bytes | None:
    """Corpo até MAX_BODY_BYTES, lido em partes; None se passar do limite (declarado ou real)."""
    try:
        if int(request.headers.get("content-length", "0")) > MAX_BODY_BYTES:
            return None
    except ValueError:
        return None
    body = bytearray()
    async for chunk in request.stream():
        body.extend(chunk)
        if len(body) > MAX_BODY_BYTES:
            return None
    return bytes(body)


@lru_cache
def get_db() -> SupabaseDb:
    return SupabaseDb.from_env()


def _reply(status: int, code: str) -> JSONResponse:
    return JSONResponse({"detail": code}, status_code=status)


def _valid_token(rec: dict | None) -> bool:
    if not rec or rec.get("revoked_at"):
        return False
    try:
        return datetime.fromisoformat(rec["expires_at"]) > datetime.now(UTC)
    except (KeyError, ValueError, TypeError):
        return False


@router.post("/ingest")
async def ingest(request: Request, authorization: str | None = Header(default=None), db=Depends(get_db)):
    body = await _read_limited(request)
    if body is None:
        return _reply(413, "payload_too_large")

    token = (authorization or "").removeprefix("Bearer ").strip() if (authorization or "").startswith("Bearer ") else ""
    if not _TOKEN_RE.match(token):
        return _reply(401, "unauthorized")
    address = _client_address(request)
    if auth_failures.blocked(address):
        return _reply(429, "rate_limited")
    # As chamadas ao banco são síncronas (httpx): fora do event loop, para um cliente lento não travar os outros.
    rec = await run_in_threadpool(db.find_agent_token, hashlib.sha256(token.encode()).hexdigest())
    if not _valid_token(rec):
        auth_failures.allow(address)
        return _reply(401, "unauthorized")
    if not limiter.allow(rec["id"]):
        return _reply(429, "rate_limited")

    try:
        payload = IngestPayload.model_validate_json(body)
    except ValidationError as e:
        # Só o tipo do erro vai para o log: nunca os valores enviados (podem ser dado pessoal).
        log.warning("ingest payload rejected: %s", sorted({err["type"] for err in e.errors()}))
        return _reply(422, "invalid_payload")

    summary = payload.model_dump(mode="json")["summary"]

    def store() -> None:
        db.save_agent_result(
            org_id=rec["org_id"],
            module=payload.module,
            collector_version=payload.collector_version,
            device_ref=payload.device_ref,
            summary=summary,
            sha256=canonical_sha256(summary),
            collected_at=payload.collected_at,
        )
        db.touch_agent_token(rec["id"])
        db.enqueue_completo(rec["org_id"])

    await run_in_threadpool(store)
    return JSONResponse({"status": "accepted"}, status_code=202)
