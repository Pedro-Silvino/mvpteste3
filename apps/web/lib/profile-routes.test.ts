import { beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  rpc: vi.fn<(name: string, args?: unknown) => Promise<{ data: string | null; error: null | { code: string; message: string } }>>(async () => ({
    data: "org-1",
    error: null,
  })),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, delete: () => undefined }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }), signInAnonymously: vi.fn() },
    rpc: calls.rpc,
  }),
}));

import { createOrganization } from "../app/comecar/actions";
import { GET } from "../app/p/[codigo]/route";

function form(extra: Record<string, string> = {}) {
  const f = new FormData();
  f.set("domain", "empresa-teste.com.br");
  f.set("acceptTerms", "on");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}
const profileCalls = () => calls.rpc.mock.calls.filter(([name]) => name === "set_org_profile");

beforeEach(() => calls.rpc.mockClear());

describe("/comecar stores the chosen profile with the company (E1)", () => {
  it("saves a valid profile right after the company is created", async () => {
    await expect(createOrganization({}, form({ perfil: "msp" }))).rejects.toThrow("REDIRECT:/diagnostico");
    expect(profileCalls()).toEqual([["set_org_profile", { p_org: "org-1", p_profile: "msp" }]]);
  });

  it("without a profile, or with an invalid one, nothing is saved: the current version", async () => {
    for (const perfil of [undefined, "", "hacker", "__proto__"]) {
      calls.rpc.mockClear();
      await expect(createOrganization({}, form(perfil === undefined ? {} : { perfil }))).rejects.toThrow("REDIRECT:/diagnostico");
      expect(profileCalls()).toHaveLength(0);
    }
  });

  it("a failure to save the profile never blocks the diagnostic", async () => {
    calls.rpc.mockImplementation(async (name: string) =>
      name === "set_org_profile" ? { data: null, error: { code: "42883", message: "function does not exist" } } : { data: "org-1", error: null },
    );
    await expect(createOrganization({}, form({ perfil: "corretor" }))).rejects.toThrow("REDIRECT:/diagnostico");
    calls.rpc.mockImplementation(async () => ({ data: "org-1", error: null }));
  });
});

describe("/p/CODIGO referral link", () => {
  const req = (code: string) => GET(new Request(`https://app.exemplo.test/p/${code}`) as never, { params: Promise.resolve({ codigo: code }) });

  it("keeps the partner for 30 days (httpOnly cookie) and goes to the client entry page", async () => {
    const res = await req("corretora-x");
    expect(res.headers.get("location")).toBe("https://app.exemplo.test/para/cliente-corretor");
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("snt_partner=corretora-x");
    expect(cookie).toContain("Max-Age=2592000");
    expect(cookie.toLowerCase()).toContain("httponly");
  });

  it("an invalid code sets no cookie and falls back to the home page", async () => {
    const res = await req("../../x");
    expect(res.headers.get("location")).toBe("https://app.exemplo.test/");
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});
