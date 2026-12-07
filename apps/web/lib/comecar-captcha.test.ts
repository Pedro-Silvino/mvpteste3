import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  signInAnonymously: vi.fn(async () => ({ error: null })),
  rpc: vi.fn(async () => ({ data: "org-1", error: null })),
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
    auth: { getUser: async () => ({ data: { user: null } }), signInAnonymously: calls.signInAnonymously },
    rpc: calls.rpc,
  }),
}));

import { createOrganization } from "../app/comecar/actions";

function form(extra: Record<string, string> = {}) {
  const f = new FormData();
  f.set("domain", "empresa-teste.com.br");
  f.set("acceptTerms", "on");
  f.set("sector", "servicos");
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
}

beforeEach(() => {
  calls.signInAnonymously.mockClear();
  calls.rpc.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

describe("/comecar anonymous sign-in with the captcha", () => {
  it("keeps working exactly as before while the captcha is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    await expect(createOrganization({}, form())).rejects.toThrow("REDIRECT:/diagnostico");
    expect(calls.signInAnonymously).toHaveBeenCalledWith(undefined);
  });

  it("refuses to create a session without a token once the captcha is on", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAA-site-key");
    const result = await createOrganization({}, form());
    expect(result.error).toMatch(/robô/i);
    expect(result.values?.domain).toBe("empresa-teste.com.br"); // o que a pessoa digitou não se perde
    expect(calls.signInAnonymously).not.toHaveBeenCalled();
    expect(calls.rpc).not.toHaveBeenCalled();
  });

  it("passes the widget token to Supabase Auth, which is who verifies it", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAA-site-key");
    await expect(createOrganization({}, form({ "cf-turnstile-response": "tok-abc" }))).rejects.toThrow("REDIRECT:/diagnostico");
    expect(calls.signInAnonymously).toHaveBeenCalledWith({ options: { captchaToken: "tok-abc" } });
  });

  it("shows the friendly message when Supabase rejects the captcha", async () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAA-site-key");
    calls.signInAnonymously.mockResolvedValueOnce({ error: { code: "captcha_failed", status: 400 } } as never);
    const result = await createOrganization({}, form({ "cf-turnstile-response": "tok-ruim" }));
    expect(result.error).toMatch(/robô/i);
    expect(calls.rpc).not.toHaveBeenCalled();
  });
});
