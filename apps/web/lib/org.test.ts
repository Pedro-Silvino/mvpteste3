import { describe, expect, it } from "vitest";
import { chooseOrgId, ORG_COOKIE } from "./org";

const rows = [
  { id: "client-new", partnerId: "p1" },
  { id: "own", partnerId: null },
  { id: "client-old", partnerId: "p1" },
];

describe("chooseOrgId", () => {
  it("defaults to the most recent company for a regular user", () => {
    expect(chooseOrgId(null, rows, false)).toBe("client-new");
  });
  it("uses the company the user chose when they belong to it", () => {
    expect(chooseOrgId("client-old", rows, true)).toBe("client-old");
    expect(chooseOrgId("client-old", rows, false)).toBe("client-old");
  });
  it("ignores a chosen company the user does not belong to", () => {
    expect(chooseOrgId("foreign", rows, false)).toBe("client-new");
  });
  it("puts a broker on its own company, never on a client by default", () => {
    expect(chooseOrgId(null, rows, true)).toBe("own");
  });
  it("sends a broker without its own company to create one", () => {
    expect(chooseOrgId(null, [{ id: "client-new", partnerId: "p1" }], true)).toBeNull();
  });
  it("returns null without memberships", () => {
    expect(chooseOrgId("own", [], false)).toBeNull();
  });
  it("names the cookie", () => {
    expect(ORG_COOKIE).toBe("snt_org");
  });
});
