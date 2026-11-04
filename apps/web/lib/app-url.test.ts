import { describe, expect, it } from "vitest";
import { baseUrl } from "./app-url";

const headers = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });

describe("baseUrl", () => {
  it("uses the host the user is on in development (any port)", () => {
    expect(baseUrl(headers({ host: "localhost:3002" }), "http://localhost:3000", false)).toBe("http://localhost:3002");
  });
  it("trusts the proxy headers and defaults to https outside localhost", () => {
    expect(baseUrl(headers({ "x-forwarded-host": "app.sentinela.com.br", host: "10.0.0.5:8080" }), undefined, false)).toBe("https://app.sentinela.com.br");
    expect(baseUrl(headers({ host: "app.sentinela.com.br", "x-forwarded-proto": "https" }), undefined, false)).toBe("https://app.sentinela.com.br");
  });
  it("prefers the configured public URL in production", () => {
    expect(baseUrl(headers({ host: "evil.example" }), "https://app.sentinela.com.br/", true)).toBe("https://app.sentinela.com.br");
  });
  it("ignores a malformed host header", () => {
    expect(baseUrl(headers({ host: "a b/<script>" }), "https://app.sentinela.com.br", false)).toBe("https://app.sentinela.com.br");
    expect(baseUrl(headers({}), undefined, false)).toBe("http://localhost:3000");
  });
});
