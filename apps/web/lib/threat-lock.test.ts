import { describe, expect, it } from "vitest";
import { FREE_THREAT_PREVIEW, splitThreats } from "./threat-lock";

const five = [{ n: "a" }, { n: "b" }, { n: "c" }, { n: "d" }, { n: "e" }];

describe("threat preview lock", () => {
  it("shows only the first ones before subscribing and counts the rest", () => {
    const r = splitThreats(five, false);
    expect(r.visible).toEqual(five.slice(0, FREE_THREAT_PREVIEW));
    expect(r.lockedCount).toBe(5 - FREE_THREAT_PREVIEW);
  });

  it("shows everything after subscribing", () => {
    const r = splitThreats(five, true);
    expect(r.visible).toHaveLength(5);
    expect(r.lockedCount).toBe(0);
  });

  it("never leaks the locked items into the visible list", () => {
    const r = splitThreats(five, false);
    expect(JSON.stringify(r)).not.toContain('"c"');
  });

  it("handles short and empty lists", () => {
    expect(splitThreats([{ n: "a" }], false)).toEqual({ visible: [{ n: "a" }], lockedCount: 0 });
    expect(splitThreats([], false)).toEqual({ visible: [], lockedCount: 0 });
  });
});
