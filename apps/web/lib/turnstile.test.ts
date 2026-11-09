import { afterEach, describe, expect, it, vi } from "vitest";
import { authErrorMessage } from "./validation/auth";
import { captchaOptions, missingCaptcha, TURNSTILE_FIELD, turnstileSiteKey } from "./turnstile";

afterEach(() => vi.unstubAllEnvs());

describe("turnstileSiteKey", () => {
  it("is off (null) when the site key is not configured", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    expect(turnstileSiteKey()).toBeNull();
  });
  it("ignores a key made only of spaces", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "   ");
    expect(turnstileSiteKey()).toBeNull();
  });
  it("returns the configured key", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAA-site-key");
    expect(turnstileSiteKey()).toBe("0x4AAAA-site-key");
  });
});

describe("captchaOptions", () => {
  it("sends nothing when there is no token (captcha off or not solved)", () => {
    expect(captchaOptions(undefined)).toBeUndefined();
    expect(captchaOptions(null)).toBeUndefined();
    expect(captchaOptions("")).toBeUndefined();
  });
  it("wraps the token in the shape Supabase Auth expects", () => {
    expect(captchaOptions("tok-123")).toEqual({ captchaToken: "tok-123" });
  });
});

describe("missingCaptcha", () => {
  it("never blocks while the captcha is off", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "");
    expect(missingCaptcha("")).toBe(false);
    expect(missingCaptcha("tok")).toBe(false);
  });
  it("blocks a request without token once the captcha is on", () => {
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "0x4AAAA-site-key");
    expect(missingCaptcha("")).toBe(true);
    expect(missingCaptcha(null)).toBe(true);
    expect(missingCaptcha("tok")).toBe(false);
  });
});

describe("constants and messages", () => {
  it("uses the field name the Turnstile widget adds to forms", () => {
    expect(TURNSTILE_FIELD).toBe("cf-turnstile-response");
  });
  it("answers a failed captcha without leaking internals", () => {
    const msg = authErrorMessage("captcha_failed", 400);
    expect(msg).toMatch(/robô/i);
    expect(msg).not.toMatch(/captcha_failed|turnstile|supabase/i);
  });
});
