import { describe, expect, it } from "vitest";
import { FRAMEWORKS, normalizeFrameworks, resolveFrameworks } from "./frameworks";
import { PROFILES } from "./profiles";

describe("framework selection", () => {
  it("lists the three frameworks, LGPD first", () => {
    expect(FRAMEWORKS.map((f) => f.id)).toEqual(["lgpd", "ciberseguro", "provimento_cnj"]);
  });

  it("always keeps LGPD, even when it is missing from the input", () => {
    expect(normalizeFrameworks(["ciberseguro"])).toEqual(["lgpd", "ciberseguro"]);
    expect(normalizeFrameworks([])).toEqual(["lgpd"]);
  });

  it("drops unknown values and duplicates, and keeps the canonical order", () => {
    expect(normalizeFrameworks(["provimento_cnj", "x", "lgpd", "lgpd", "ciberseguro", 3, null])).toEqual(["lgpd", "ciberseguro", "provimento_cnj"]);
  });

  it("treats anything that is not a list as just LGPD", () => {
    for (const bad of [undefined, null, "lgpd", 5, {}]) expect(normalizeFrameworks(bad)).toEqual(["lgpd"]);
  });

  it("uses what the company chose; without a choice, the door's rule; without a door, only LGPD", () => {
    expect(resolveFrameworks(["lgpd", "provimento_cnj"], PROFILES.empresa)).toEqual(["lgpd", "provimento_cnj"]);
    expect(resolveFrameworks(null, PROFILES.cartorio)).toEqual(["lgpd", "provimento_cnj"]);
    expect(resolveFrameworks(null, PROFILES["cliente-corretor"])).toEqual(["lgpd", "ciberseguro"]);
    expect(resolveFrameworks(null, null)).toEqual(["lgpd"]);
  });
});

import { defaultFrameworksFor } from "./frameworks";

describe("frameworks pre-selected at sign-up (rule by activity and by who referred)", () => {
  it("LGPD for everyone", () => {
    expect(defaultFrameworksFor({ sector: "comercio", referredByBroker: false })).toEqual(["lgpd"]);
  });

  it("a notary office also gets the CNJ provimento", () => {
    expect(defaultFrameworksFor({ sector: "cartorio", referredByBroker: false })).toEqual(["lgpd", "provimento_cnj"]);
  });

  it("someone who came from a broker also gets cyber insurance", () => {
    expect(defaultFrameworksFor({ sector: "servicos", referredByBroker: true })).toEqual(["lgpd", "ciberseguro"]);
  });

  it("both rules add up, and an unknown or empty activity falls back to LGPD", () => {
    expect(defaultFrameworksFor({ sector: "cartorio", referredByBroker: true })).toEqual(["lgpd", "ciberseguro", "provimento_cnj"]);
    expect(defaultFrameworksFor({ sector: "", referredByBroker: false })).toEqual(["lgpd"]);
    expect(defaultFrameworksFor({ sector: "xyz", referredByBroker: false })).toEqual(["lgpd"]);
  });
});
