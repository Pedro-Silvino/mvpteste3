import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TurnstileWidget } from "../app/_components/turnstile-widget";

const read = (rel: string) => readFileSync(join(__dirname, "..", "app", rel), "utf8");

afterEach(() => vi.unstubAllEnvs());

describe("Turnstile widget", () => {
  it("renders nothing while the site key is not configured (captcha off)", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    expect(renderToStaticMarkup(createElement(TurnstileWidget))).toBe("");
  });
});

describe("every Supabase Auth entry point carries the captcha", () => {
  it("/comecar (server action form) shows the widget and resets it after each submit", () => {
    const src = read("comecar/org-form.tsx");
    expect(src).toContain("<TurnstileWidget");
    expect(src).toMatch(/<TurnstileWidget key=\{String\(pending\)\}/);
  });

  it.each([
    ["entrar/login-form.tsx", "signInWithPassword"],
    ["corretor/cadastro/signup-form.tsx", "signUp"],
    ["esqueci-senha/forgot-form.tsx", "resetPasswordForEmail"],
  ])("%s sends the token with %s and blocks the request when it is missing", (file, call) => {
    const src = read(file);
    expect(src).toContain("<TurnstileWidget");
    expect(src).toContain("missingCaptcha(captcha)");
    expect(src).toContain("captchaOptions(captcha)");
    expect(src.indexOf("missingCaptcha(captcha)")).toBeLessThan(src.indexOf(call)); // checa antes de chamar o Auth
    expect(src).toContain("setCaptchaReset"); // o token vale uma vez só
  });

  it("the password-reset form tells a failed captcha apart from a silent success", () => {
    expect(read("esqueci-senha/forgot-form.tsx")).toContain('"captcha_failed"');
  });
});
