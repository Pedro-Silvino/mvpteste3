"""PROPOSTA (não executa sozinha): E2E do Sentinela com checagem de acessibilidade.

Onde colocar quando aprovado: e2e/test_fluxo_completo.py (pasta nova, fora de apps/ e worker/).
Como rodar (usa o Playwright que o worker já tem fixado, sem dependência nova):
    E2E_CONFIRM_DISPOSABLE_DB=1 E2E_BASE_URL=http://localhost:3100 \
    E2E_STAFF_EMAIL=... E2E_STAFF_PASSWORD=... \
    uv run --project worker pytest e2e -q

Regras de segurança (CLAUDE.md §4.13 e §3):
- Recusa rodar sem E2E_CONFIRM_DISPOSABLE_DB=1: o fluxo cria empresas e contas de verdade.
- Só roda contra banco descartável (Supabase local ou projeto de staging). NUNCA contra o sentinela-mvp
  de produção. Contra o remoto exige E2E_ALLOW_REMOTE=1 e a limpeza abaixo.
- Dados 100% fictícios: e-mails e2e+<ts>@example.com, domínios e2e-<ts>.example.com.
- Conta de staff vem de variáveis de ambiente (criada e promovida à mão no banco de teste). Sem segredo no repo.

Limpeza (SQL, para o banco de teste):
    delete from public.organizations where domain ~ '^(e2e-[0-9]+|staff-[0-9]+)\\.example\\.com$';
    delete from auth.users where email like 'e2e+%@example.com';
    -- arquivos no Storage: apagar pelo painel ou pela API (SQL é bloqueado).
"""

import os
import re
import time

import pytest
from playwright.sync_api import Page, expect, sync_playwright

BASE = os.environ.get("E2E_BASE_URL", "http://localhost:3100")
PASSWORD = "E2e-Teste-Sentinela-9x!"  # senha só de conta fictícia de teste
TS = int(time.time())
FORBIDDEN = ["empresa segura", "100% seguro", "risco zero", "certificação", "garantia de aceitação",
             "desconto no seguro", "blindagem", "seguro técnico"]  # CLAUDE.md §5 ("certificado" do SSL é permitido)

pytestmark = pytest.mark.skipif(
    os.environ.get("E2E_CONFIRM_DISPOSABLE_DB") != "1",
    reason="defina E2E_CONFIRM_DISPOSABLE_DB=1 (o teste grava dados de verdade)",
)

# Checagem de acessibilidade sem dependência: o mesmo roteiro usado na auditoria de 2026-11-08.
# Se o time aprovar o axe-core (pacote novo, versão fixa), troque por axe.run() e mantenha estas regras.
A11Y_JS = """() => {
  const out = [];
  const vis = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const name = e => (e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.innerText
    || e.getAttribute('title') || '').trim();
  document.querySelectorAll('button,a[href],[role=button]').forEach(e => { if (vis(e) && !name(e)) out.push('sem nome: ' + e.outerHTML.slice(0, 80)); });
  document.querySelectorAll('input:not([type=hidden]),select,textarea').forEach(e => {
    if (!vis(e)) return; const id = e.id;
    const lab = (id && document.querySelector('label[for="' + id + '"]')) || e.closest('label');
    if (!lab && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')) out.push('campo sem label: ' + e.outerHTML.slice(0, 80)); });
  document.querySelectorAll('img').forEach(e => { if (!e.hasAttribute('alt')) out.push('img sem alt'); });
  if (document.querySelectorAll('h1').length !== 1) out.push('h1 != 1');
  if (!document.documentElement.lang) out.push('html sem lang');
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('scroll horizontal');
  return out; }"""


def check_page(page: Page, path: str):
    """Abre a rota, falha em erro 5xx, texto proibido e problemas básicos de acessibilidade."""
    errors: list[str] = []
    page.on("response", lambda r: errors.append(f"HTTP {r.status} {r.url}") if r.status >= 500 else None)
    resp = page.goto(f"{BASE}{path}", wait_until="networkidle")
    assert resp is not None and resp.status < 400, f"{path} -> {resp and resp.status}"
    skip = page.get_by_text("Continuar sem o tutorial")
    if skip.count():
        skip.first.click()
    body = page.inner_text("body").lower()
    for word in FORBIDDEN:
        assert word not in body, f"texto proibido '{word}' em {path}"
    problems = page.evaluate(A11Y_JS)
    assert not problems, f"acessibilidade em {path}: {problems}"
    assert not errors, errors


@pytest.fixture(scope="module")
def browser():
    with sync_playwright() as p:
        b = p.chromium.launch()
        yield b
        b.close()


@pytest.fixture(scope="module", params=[(375, 800), (1280, 800)], ids=["375px", "desktop"])
def viewport(request):
    return {"width": request.param[0], "height": request.param[1]}


@pytest.fixture(scope="module")
def company(browser, viewport):
    """Cadastro anônimo + diagnóstico respondido + conta criada. Devolve o contexto logado."""
    ctx = browser.new_context(viewport=viewport)
    page = ctx.new_page()
    page.goto(f"{BASE}/comecar")
    page.fill("#domain", f"e2e-{TS}-{viewport['width']}.example.com")
    page.check("input[name=acceptTerms]")
    page.click("button[type=submit]")
    page.wait_for_url("**/diagnostico", timeout=30_000)
    for _ in range(40):  # responde sempre a 1ª opção; para quando sai do diagnóstico
        if "/diagnostico" not in page.url:
            break
        page.locator("[role=radio]").first.click()
        page.wait_for_timeout(250)
    page.wait_for_url(re.compile(r".*/(executivo|resultado).*"), timeout=90_000)
    page.goto(f"{BASE}/conta")
    page.fill("#email", f"e2e+{TS}-{viewport['width']}@example.com")
    page.fill("#password", PASSWORD)
    page.click("button[type=submit]")
    page.wait_for_url("**/painel", timeout=30_000)
    yield ctx
    ctx.close()


PUBLIC = ["/", "/comecar", "/entrar", "/corretores", "/termos", "/privacidade", "/esqueci-senha"]
FREE_PANEL = ["/painel", "/executivo", "/painel/relatorio", "/painel/riscos", "/painel/respostas",
              "/painel/planos", "/painel/empresa", "/painel/sos"]
PAID_PANEL = ["/painel/agente", "/painel/evidencias", "/painel/dossie", "/painel/documentos"]


@pytest.mark.parametrize("path", PUBLIC)
def test_paginas_publicas(browser, viewport, path):
    check_page(browser.new_context(viewport=viewport).new_page(), path)


def test_diagnostico_gera_resultado_e_pdf_gratis(company):
    page = company.new_page()
    page.goto(f"{BASE}/executivo", wait_until="networkidle")
    expect(page.get_by_text("de 100").first).to_be_visible()
    pdf = company.request.get(f"{BASE}/resultado/pdf")
    assert pdf.status == 200 and pdf.body().startswith(b"%PDF")


@pytest.mark.parametrize("path", FREE_PANEL)
def test_painel_gratis(company, path):
    check_page(company.new_page(), path)


def test_staff_nao_aparece_para_cliente(company):
    assert company.new_page().goto(f"{BASE}/staff").status == 404


def test_pedido_de_plano_aprovacao_e_recursos_pagos(browser, company):
    """Cliente pede o Médio; staff aprova; recursos pagos abrem. Precisa de E2E_STAFF_EMAIL/PASSWORD."""
    if not os.environ.get("E2E_STAFF_EMAIL"):
        pytest.skip("sem conta de staff de teste (E2E_STAFF_EMAIL/E2E_STAFF_PASSWORD)")
    client = company.new_page()
    client.goto(f"{BASE}/painel/planos", wait_until="networkidle")
    if client.get_by_text("Continuar sem o tutorial").count():
        client.get_by_text("Continuar sem o tutorial").first.click()
    client.get_by_role("button", name="Quero este plano").nth(1).click()  # Médio
    expect(client.get_by_text("Pedido de plano Médio recebido")).to_be_visible(timeout=10_000)

    staff = browser.new_context().new_page()
    staff.goto(f"{BASE}/entrar")
    staff.fill("#email", os.environ["E2E_STAFF_EMAIL"])
    staff.fill("#password", os.environ["E2E_STAFF_PASSWORD"])
    staff.click("button[type=submit]")
    staff.goto(f"{BASE}/staff", wait_until="networkidle")
    staff.locator("a[href^='/staff/org/']", has_text=f"e2e-{TS}").first.click()
    staff.select_option("select[name=plan]", "pro")
    staff.locator("form:has(select[name=plan]) button").click()
    staff.wait_for_timeout(2_000)

    for path in PAID_PANEL:
        check_page(company.new_page(), path)
