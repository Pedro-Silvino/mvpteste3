import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import Loading from "../app/loading";

describe("root loading state", () => {
  const html = renderToStaticMarkup(createElement(Loading));
  it("is announced to screen readers as a polite status", () => {
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain("Carregando");
  });
  it("only animates when the user has not asked for reduced motion", () => {
    expect(html).toContain("motion-safe:animate-pulse");
    expect(html).not.toMatch(/(?<!motion-safe:)animate-pulse/);
  });
});
