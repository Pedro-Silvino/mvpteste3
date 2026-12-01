import { afterEach, describe, expect, it } from "vitest";
import { captchaMissing, captchaOptions, turnstileSiteKey } from "./captcha";

describe("captcha", () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  });

  it("stays off when the site key is empty", () => {
    expect(turnstileSiteKey()).toBeNull();
    expect(captchaMissing("")).toBe(false);
    expect(captchaMissing(null)).toBe(false);
  });

  it("requires a token only after the site key is set", () => {
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "  site-key  ";
    expect(turnstileSiteKey()).toBe("site-key");
    expect(captchaMissing("")).toBe(true);
    expect(captchaMissing("  token  ")).toBe(false);
  });

  it("omits an empty token and forwards a real one", () => {
    expect(captchaOptions("")).toBeUndefined();
    expect(captchaOptions("  abc  ")).toEqual({ captchaToken: "abc" });
  });
});
