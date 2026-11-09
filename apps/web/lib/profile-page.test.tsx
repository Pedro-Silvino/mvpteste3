import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ cookie: undefined as string | undefined, brand: null as string | null }));

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (state.cookie ? { value: state.cookie } : undefined) }) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc: async () => ({ data: state.brand, error: null }) }) }));

import ProfilePage from "../app/para/[perfil]/page";

const render = async (perfil: string) => renderToStaticMarkup(await ProfilePage({ params: Promise.resolve({ perfil }) }));

beforeEach(() => {
  state.cookie = undefined;
  state.brand = null;
});

describe("/para/[perfil] (E1)", () => {
  it("an invalid profile sends the visitor to today's home page", async () => {
    await expect(render("nao-existe")).rejects.toThrow("REDIRECT:/");
    await expect(render("constructor")).rejects.toThrow("REDIRECT:/");
  });

  it("each destination has its own page, its own call to action and the page landmark", async () => {
    const msp = await render("msp");
    expect(msp).toContain('id="conteudo"');
    expect(msp).toContain("ficha interna");
    expect(await render("empresa")).toContain("/comecar?perfil=empresa");
  });

  it("shows the partner brand only when the database returns one (registered authorization)", async () => {
    state.cookie = "corretora-x";
    expect(await render("cliente-corretor")).not.toContain("Indicado por");
    state.brand = "Corretora X Ltda";
    const html = await render("cliente-corretor");
    expect(html).toContain("Indicado por Corretora X Ltda");
    expect(html).toContain("prestado pelo Sentinela");
  });

  it("without the partner cookie there is no brand, even if one exists", async () => {
    state.brand = "Corretora X Ltda";
    expect(await render("cliente-corretor")).not.toContain("Indicado por");
  });
});
