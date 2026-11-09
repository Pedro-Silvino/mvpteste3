import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { trapTarget } from "./focus-trap";

const items = ["a", "b", "c"];

describe("trapTarget (where Tab should go inside a dialog)", () => {
  it("lets the browser move focus in the middle of the dialog", () => {
    expect(trapTarget(false, items, "a")).toBeNull();
    expect(trapTarget(false, items, "b")).toBeNull();
    expect(trapTarget(true, items, "c")).toBeNull();
  });
  it("wraps from the last control back to the first on Tab", () => {
    expect(trapTarget(false, items, "c")).toBe("a");
  });
  it("wraps from the first control to the last on Shift+Tab", () => {
    expect(trapTarget(true, items, "a")).toBe("c");
  });
  it("pulls focus back in when it is outside the dialog", () => {
    expect(trapTarget(false, items, "outside")).toBe("a");
    expect(trapTarget(true, items, null)).toBe("c");
  });
  it("does nothing when the dialog has no focusable control", () => {
    expect(trapTarget(false, [], null)).toBeNull();
  });
  it("keeps focus on the only control", () => {
    expect(trapTarget(false, ["x"], "x")).toBe("x");
    expect(trapTarget(true, ["x"], "x")).toBe("x");
  });
});

describe("dialogs use the trap", () => {
  const read = (rel: string) => readFileSync(join(__dirname, "..", "app", rel), "utf8");
  it.each(["painel/onboarding-tour.tsx", "painel/sos/sos-flow.tsx"])("%s traps focus inside its dialog", (file) => {
    const src = read(file);
    expect(src).toContain("useFocusTrap(");
    expect(src).toMatch(/ref=\{[a-zA-Z]+\}\s+role="dialog"|role="dialog"[\s\S]{0,400}ref=\{/); // o diálogo recebe a ref
  });
});

describe("small text", () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : e.name.endsWith(".tsx") ? [join(dir, e.name)] : [],
    );
  it("has no text under 12 px in the app", () => {
    const root = join(__dirname, "..");
    const offenders = walk(join(root, "app")).filter((f) => /text-\[(9|10|11)px\]/.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => f.replace(root, ""))).toEqual([]);
  });
});
