import { describe, expect, it } from "vitest";
import { chooseOrgId, ORG_COOKIE } from "./org";

describe("chooseOrgId", () => {
  const ids = ["org-new", "org-mid", "org-old"];
  it("defaults to the most recent company", () => {
    expect(chooseOrgId(null, ids)).toBe("org-new");
  });
  it("uses the company the user chose when they belong to it", () => {
    expect(chooseOrgId("org-old", ids)).toBe("org-old");
  });
  it("ignores a chosen company the user does not belong to", () => {
    expect(chooseOrgId("org-foreign", ids)).toBe("org-new");
  });
  it("returns null without memberships", () => {
    expect(chooseOrgId("org-old", [])).toBeNull();
  });
  it("names the cookie", () => {
    expect(ORG_COOKIE).toBe("snt_org");
  });
});
