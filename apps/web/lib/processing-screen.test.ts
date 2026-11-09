import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/auth/actions", () => ({ signOut: async () => undefined }));

import { ProcessingScreen } from "../app/_components/processing-screen";
import { CHECKS, PHASES, TIPS } from "./processing";

describe("ProcessingScreen (first paint)", () => {
  const html = renderToStaticMarkup(createElement(ProcessingScreen, { reportReady: false }));

  it("starts on the first phase and explains what it is doing", () => {
    expect(html).toContain(PHASES[0].title);
    expect(html).toContain(PHASES[0].subtitle);
    expect(html).toContain(CHECKS[0].label);
    expect(html).toContain(CHECKS[0].why);
  });

  it("shows a progress bar that starts at zero, with an accessible name", () => {
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="0"');
    expect(html).toContain("Progresso");
  });

  it("lists every phase so the person sees what is coming", () => {
    for (const p of PHASES) expect(html).toContain(p.title);
  });

  it("starts with the first tip", () => {
    expect(html).toContain(TIPS[0]);
  });

  it("announces only the phase to screen readers, not every tick", () => {
    expect(html.match(/aria-live="polite"/g)?.length).toBe(1);
  });

  it("does not claim a result for any check", () => {
    expect(html.toLowerCase()).not.toMatch(/encontramos|aprovad|reprovad|falhou/);
  });

  it("only animates when the user has not asked for reduced motion", () => {
    expect(html).not.toMatch(/(?<!motion-safe:)animate-(spin|pulse|ping)/);
  });
});
