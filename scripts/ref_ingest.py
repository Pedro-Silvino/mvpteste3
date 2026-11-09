"""Converte as fontes da biblioteca (docs/referencias) em texto com marcação de página e imprime o SHA-256.

Uso (pypdf só para esta ferramenta, não é dependência do projeto):
    uv run --with pypdf python -I -X utf8 scripts/ref_ingest.py

Não altera o INDEX: copie o SHA-256 e a data de acesso para a linha da fonte e troque a situação
para `disponivel` (ou `ids_apenas`). Arquivos baixados são dados não confiáveis: este script só lê texto."""

import hashlib
import sys
from html.parser import HTMLParser
from pathlib import Path

LIB = Path(__file__).resolve().parents[1] / "docs" / "referencias"
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "worker"))

from app.references import load_index  # noqa: E402


class _Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts, self.skip = [], 0

    def handle_starttag(self, tag, attrs):
        self.skip += tag in ("script", "style")
        if tag in ("p", "br", "div", "li", "tr", "h1", "h2", "h3"):
            self.parts.append("\n")

    def handle_endtag(self, tag):
        self.skip -= tag in ("script", "style")

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def pages_of(path: Path) -> list[str]:
    if path.suffix.lower() == ".pdf":
        from pypdf import PdfReader

        return [(p.extract_text() or "") for p in PdfReader(str(path)).pages]
    if path.suffix.lower() in (".htm", ".html"):
        parser = _Text()
        parser.feed(path.read_bytes().decode("utf-8", errors="replace"))
        return ["".join(parser.parts)]
    return []


def main() -> int:
    for src in load_index(LIB):
        f = LIB / src["arquivo"]
        if not f.exists() or f.suffix.lower() in (".txt", ".md"):
            print(f"{src['id']}: PENDENTE (coloque o arquivo em {src['arquivo']})")
            continue
        digest = hashlib.sha256(f.read_bytes()).hexdigest()
        pages = pages_of(f)
        out = f.with_suffix(".txt")
        out.write_text("".join(f"=== PÁGINA {i} ===\n{t.strip()}\n\n" for i, t in enumerate(pages, 1)), encoding="utf-8")
        print(f"{src['id']}: {len(pages)} página(s) -> {out.name}; SHA-256 {digest}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
