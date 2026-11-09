"""Biblioteca de referência (docs/referencias/): toda citação precisa existir na biblioteca (D55)."""

import csv
import hashlib
import json
import re
from pathlib import Path

import pytest

from app import references
from app.documents import DOC_TITLES, build_document_context, render_document_html
from datetime import date

ROOT = Path(__file__).resolve().parents[2]
LIB = ROOT / "docs" / "referencias"
TEMPLATES = ROOT / "worker" / "templates" / "docs"
STATUSES = {"disponivel", "pendente", "ids_apenas"}
ROW_STATUSES = {"confirmado", "pendente_fonte"}


def sources():
    return references.load_index(LIB)


def test_index_has_required_columns_and_unique_ids():
    rows = sources()
    assert rows, "INDEX vazio"
    ids = [r["id"] for r in rows]
    assert len(ids) == len(set(ids))
    for r in rows:
        for col in ("id", "titulo", "orgao", "versao", "url", "acesso", "sha256", "licenca", "situacao", "uso", "arquivo"):
            assert col in r, col
        assert r["situacao"] in STATUSES, r["id"]


def test_expected_sources_are_listed():
    ids = {r["id"] for r in sources()}
    expected = {
        "REF-LGPD", "REF-ANPD-RES-2-2022", "REF-ANPD-RES-15-2024", "REF-ANPD-RES-18-2024",
        "REF-ANPD-RES-19-2024", "REF-ANPD-GUIA-SEG-2021", "REF-CIS-V8-IG1", "REF-CISA-KEV",
        "REF-EPSS", "REF-NVD",
    }
    assert expected <= ids


def test_available_sources_have_file_hash_and_text_with_page_markers():
    for r in sources():
        if r["situacao"] == "pendente":
            continue
        f = LIB / r["arquivo"]
        assert f.exists(), r["id"]
        assert r["sha256"] and r["acesso"], r["id"]
        if r["situacao"] == "disponivel":
            txt = f.with_suffix(".txt")
            assert txt.exists(), f"{r['id']}: falta o texto convertido"
            assert re.search(r"^=== PÁGINA \d+ ===$", txt.read_text(encoding="utf-8"), re.M), r["id"]


def test_pending_sources_are_not_pretending_to_have_a_hash():
    for r in sources():
        if r["situacao"] == "pendente":
            assert r["sha256"] in ("", "—"), r["id"]


def test_ids_only_sources_never_carry_copied_text():
    assert references.ids_only_violations("5.1\n6.3\n# comentário\n10.1\n") == []
    assert references.ids_only_violations("5.1 Estabelecer e manter um inventário de contas\n") != []
    for r in sources():
        if r["situacao"] == "ids_apenas":
            txt = (LIB / r["arquivo"]).read_text(encoding="utf-8")
            assert references.ids_only_violations(txt) == [], r["id"]


# ---------------------------------------------------------------- mapeamento Base12


def mapping():
    with open(LIB / "mapeamentos" / "base12-fontes.csv", encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def base12_ids():
    data = json.loads((ROOT / "docs" / "BASE12.json").read_text(encoding="utf-8"))
    return [c["id"] for c in data["controles"]]


def test_every_base12_control_has_at_least_one_source():
    by_control = {}
    for row in mapping():
        by_control.setdefault(row["controle"], []).append(row)
    for cid in base12_ids():
        assert by_control.get(cid), f"{cid} sem fonte no mapeamento"


def test_mapping_rows_point_to_known_sources_with_honest_status():
    index = {r["id"]: r for r in sources()}
    for row in mapping():
        assert row["status"] in ROW_STATUSES, row
        assert row["fonte_id"] in index, row
        src = index[row["fonte_id"]]
        if row["status"] == "confirmado":
            assert src["situacao"] == "disponivel", f"{row['fonte_id']} ainda não está na biblioteca"
            assert references.locator_exists(LIB, src, row["localizador"]), row
        else:
            assert src["situacao"] in ("pendente", "ids_apenas"), row


def test_mapping_covers_every_control_with_lgpd_and_cis():
    for cid in base12_ids():
        sources_for = {r["fonte_id"] for r in mapping() if r["controle"] == cid}
        assert "REF-CIS-V8-IG1" in sources_for, cid
        assert "REF-LGPD" in sources_for, cid


# ---------------------------------------------------------------- citações


CITATION = re.compile(r"fonte:\s*(REF-[A-Z0-9-]+),\s*([^\n<\])]+?)(?=\s*(?:[<\])\n]|$))")


def library_markdown():
    return [p for p in LIB.rglob("*.md") if p.name not in ("frases-proibidas.md",)]


def test_every_cited_source_phrase_exists_in_library_text():
    index = {r["id"]: r for r in sources()}
    files = library_markdown() + sorted(TEMPLATES.glob("*.html"))
    for p in files:
        for m in CITATION.finditer(p.read_text(encoding="utf-8")):
            ref, loc = m.group(1), m.group(2).strip()
            assert ref in index, f"{p.name}: fonte desconhecida {ref}"
            assert index[ref]["situacao"] == "disponivel", f"{p.name}: cita {ref}, que não está na biblioteca"
            assert references.locator_exists(LIB, index[ref], loc), f"{p.name}: '{loc}' não existe em {ref}"


def test_citation_pattern_matches_the_documented_format():
    m = CITATION.search("texto (fonte: REF-LGPD, art. 48) fim")
    assert m and m.group(1) == "REF-LGPD" and m.group(2) == "art. 48"


LEGAL_MENTION = re.compile(r"art\.\s*\d+|LGPD|ANPD|Resolu[çc][ãa]o|CIS Controls", re.I)


@pytest.mark.parametrize("name", sorted(p.name for p in TEMPLATES.glob("*.html") if not p.name.startswith("_")))
def test_legal_lines_in_templates_have_source_or_say_it_is_not_in_the_library(name):
    for n, line in enumerate((TEMPLATES / name).read_text(encoding="utf-8").splitlines(), 1):
        if LEGAL_MENTION.search(line):
            assert "fonte:" in line or "não está na biblioteca" in line or "cite(" in line, f"{name}:{n}: trecho jurídico sem fonte: {line.strip()[:90]}"


def test_forbidden_phrases_list_is_respected_by_the_document_templates():
    phrases = [
        m.group(1).lower()
        for m in re.finditer(r'^- "(.+)"\s*$', (LIB / "frases-proibidas.md").read_text(encoding="utf-8"), re.M)
    ]
    assert len(phrases) >= 10
    for p in TEMPLATES.glob("*.html"):
        low = p.read_text(encoding="utf-8").lower()
        for phrase in phrases:
            assert phrase not in low, f"{p.name}: '{phrase}'"


def test_required_library_files_exist():
    for rel in ("INDEX.md", "glossario.md", "frases-proibidas.md", "specs-documentos/plano-incidente.md"):
        assert (LIB / rel).exists(), rel
    for folder in ("legal", "frameworks", "seguradoras", "ameacas", "mapeamentos", "specs-documentos"):
        assert (LIB / folder).is_dir(), folder


# ---------------------------------------------------------------- gerador: sem fonte, "não está na biblioteca"


def test_cite_returns_not_in_library_when_source_is_pending():
    out = references.cite("REF-LGPD", "art. 48", lib=LIB)
    src = {r["id"]: r for r in sources()}["REF-LGPD"]
    if src["situacao"] == "pendente":
        assert "não está na biblioteca" in out and "fonte:" not in out


def test_cite_unknown_source_or_missing_library_is_never_a_fake_citation(tmp_path):
    assert "não está na biblioteca" in references.cite("REF-INVENTADA", "art. 1", lib=LIB)
    assert "não está na biblioteca" in references.cite("REF-LGPD", "art. 48", lib=tmp_path / "nao-existe")


def test_cite_with_available_source_cites_only_if_locator_exists(tmp_path):
    (tmp_path / "legal").mkdir()
    txt = tmp_path / "legal" / "x.txt"
    txt.write_text("=== PÁGINA 1 ===\nArt. 48. O controlador deverá comunicar.\n", encoding="utf-8")
    pdf = tmp_path / "legal" / "x.pdf"
    pdf.write_bytes(b"pdf")
    digest = hashlib.sha256(b"pdf").hexdigest()
    (tmp_path / "INDEX.md").write_text(
        "| ID | Título | Órgão | Versão/data | URL | Acesso | SHA-256 | Licença | Situação | Onde é usado | Arquivo |\n"
        "|---|---|---|---|---|---|---|---|---|---|---|\n"
        f"| REF-X | t | o | v | u | 01/01/2026 | {digest} | l | disponivel | uso | legal/x.pdf |\n",
        encoding="utf-8",
    )
    assert references.cite("REF-X", "art. 48", lib=tmp_path) == "fonte: REF-X, art. 48"
    assert "não está na biblioteca" in references.cite("REF-X", "art. 99", lib=tmp_path)


def test_rendered_documents_keep_the_pending_marker_for_legal_lines():
    for kind in DOC_TITLES:
        html = render_document_html(
            kind, build_document_context(kind, "Empresa Exemplo Ltda", "11222333000181", "Maria", 1, date(2026, 11, 9))
        )
        assert "[REVISÃO JURÍDICA]" in html
