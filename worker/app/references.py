"""Biblioteca de referência (docs/referencias/). Texto jurídico só cita o que está nela (D55).

Regra: sem fonte disponível, ou com localizador que não existe no texto, o resultado é
"não está na biblioteca". Nunca devolve citação inventada."""

import re
from pathlib import Path

_COLS = ("id", "titulo", "orgao", "versao", "url", "acesso", "sha256", "licenca", "situacao", "uso", "arquivo")
_ID_LINE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")

DEFAULT_LIB = Path(__file__).resolve().parents[2] / "docs" / "referencias"
NOT_IN_LIBRARY = "não está na biblioteca"


def load_index(lib: Path) -> list[dict]:
    path = Path(lib) / "INDEX.md"
    if not path.exists():
        return []
    rows = []
    for line in path.read_text(encoding="utf-8").splitlines():
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if not line.startswith("|") or len(cells) != len(_COLS) or cells[0] in ("ID", "") or set(cells[0]) <= {"-"}:
            continue
        rows.append(dict(zip(_COLS, cells)))
    return rows


def locator_exists(lib: Path, source: dict, locator: str) -> bool:
    txt = (Path(lib) / source["arquivo"]).with_suffix(".txt")
    if not locator.strip() or not txt.exists():
        return False
    return locator.strip().lower() in txt.read_text(encoding="utf-8").lower()


def ids_only_violations(text: str) -> list[str]:
    """Fontes marcadas 'ids_apenas' (licença sem derivação) só podem ter identificadores, um por linha."""
    return [
        line.strip()
        for line in text.splitlines()
        if line.strip() and not line.lstrip().startswith("#") and not _ID_LINE.match(line.strip())
    ]


def cite(ref_id: str, locator: str, lib: Path | None = None) -> str:
    lib = Path(lib) if lib else DEFAULT_LIB
    src = next((r for r in load_index(lib) if r["id"] == ref_id), None)
    if src and src["situacao"] == "disponivel" and locator_exists(lib, src, locator):
        return f"fonte: {ref_id}, {locator}"
    return f"[{NOT_IN_LIBRARY}: {ref_id}, {locator}]"
