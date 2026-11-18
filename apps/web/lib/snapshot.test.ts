import { describe, expect, it } from "vitest";
import { CLIPBOARD_PREFIX } from "./agent-info";
import { canonicalJson, parseManualSnapshot } from "./snapshot";

const NOW = new Date("2026-11-18T15:10:00.000Z");
const payload = (over: Record<string, unknown> = {}, machine: Record<string, unknown> = {}) => ({
  module: "windows",
  collector_version: "1.0.0-clip",
  collected_at: "2026-11-18T15:06:40.2824322Z",
  device_ref: "e07a8fabfcf3f1639864377557ed36209f6eb0a7b0db5f6721beca684ec43c26",
  summary: {
    machine: { os_supported: true, last_update_days: 3, av_active: true, av_age_days: 0, user_is_local_admin: false, is_laptop: true, bitlocker: null, ...machine },
  },
  ...over,
});
const b64 = (o: unknown) => `${CLIPBOARD_PREFIX}${Buffer.from(typeof o === "string" ? o : JSON.stringify(o), "utf8").toString("base64")}`;
const parse = (input: string) => parseManualSnapshot(input, NOW);

describe("parseManualSnapshot: accepts exactly what the worker's /ingest accepts", () => {
  it("accepts the clipboard format (prefix + Base64 of the UTF-8 JSON)", () => {
    const r = parse(b64(payload()));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.module).toBe("windows");
      expect(r.data.summary.machine.bitlocker).toBeNull();
      expect(r.data.collected_at).toBe("2026-11-18T15:06:40.282Z");
    }
  });
  it("accepts the plain JSON too, and ignores spaces and line breaks around or inside the paste", () => {
    expect(parse(JSON.stringify(payload())).ok).toBe(true);
    const wrapped = `  ${b64(payload()).replace(/(.{40})/g, "$1\r\n")}\n `;
    expect(parse(wrapped).ok).toBe(true);
  });
  it("rejects what is not Base64 or not JSON", () => {
    expect(parse(`${CLIPBOARD_PREFIX}@@@não-é-base64@@@`).ok).toBe(false);
    expect(parse(b64("{isto não é json")).ok).toBe(false);
    expect(parse("").ok).toBe(false);
    expect(parse("   ").ok).toBe(false);
    expect(parse("lixo qualquer").ok).toBe(false);
  });
  it("rejects an oversized paste before decoding it", () => {
    expect(parse(`${CLIPBOARD_PREFIX}${"A".repeat(20_000)}`).ok).toBe(false);
    expect(parse(" ".repeat(20_000) + JSON.stringify(payload())).ok).toBe(false);
  });
});

describe("strict validation (an unknown field is refused, so names and lists never get in)", () => {
  it("refuses extra fields at the top, in the summary and in the machine", () => {
    expect(parse(b64(payload({ hostname: "PC-DA-MARIA" }))).ok).toBe(false);
    expect(parse(b64(payload({ summary: { machine: payload().summary.machine, users: ["a@b.com"] } }))).ok).toBe(false);
    expect(parse(b64(payload({}, { hostname: "PC-DA-MARIA" }))).ok).toBe(false);
    expect(parse(b64(payload({}, { open_ports: [3389] }))).ok).toBe(false);
  });
  it("only accepts the windows module and a safe collector version", () => {
    expect(parse(b64(payload({ module: "m365" }))).ok).toBe(false);
    for (const v of ["<script>alert(1)</script>", "1.0 ; drop", "a".repeat(21), ""]) expect(parse(b64(payload({ collector_version: v }))).ok, v).toBe(false);
  });
  it("requires the machine reference to be a hash, never a name", () => {
    for (const ref of ["PC-DA-MARIA", "e07a", "E07A8FABFCF3F1639864377557ED3620", "x".repeat(40), null, ""]) {
      expect(parse(b64(payload({ device_ref: ref }))).ok, String(ref)).toBe(false);
    }
  });
  it("checks types and ranges of every field", () => {
    expect(parse(b64(payload({}, { av_active: "sim" }))).ok).toBe(false);
    expect(parse(b64(payload({}, { last_update_days: -1 }))).ok).toBe(false);
    expect(parse(b64(payload({}, { last_update_days: 40000 }))).ok).toBe(false);
    expect(parse(b64(payload({}, { av_age_days: 1.5 }))).ok).toBe(false);
    expect(parse(b64(payload({}, { is_laptop: undefined }))).ok).toBe(false); // every field must be present (true, false or null)
    expect(parse(b64(payload({}, { last_update_days: null, av_active: null, bitlocker: null }))).ok).toBe(true);
  });
  it("refuses an evidence that is from the future or older than a day", () => {
    expect(parse(b64(payload({ collected_at: "2026-11-18T16:00:00Z" }))).ok).toBe(false);
    expect(parse(b64(payload({ collected_at: "2026-11-17T14:00:00Z" }))).ok).toBe(false);
    expect(parse(b64(payload({ collected_at: "2026-11-17T16:00:00Z" }))).ok).toBe(true);
    expect(parse(b64(payload({ collected_at: "ontem" }))).ok).toBe(false);
  });
  it("never echoes the pasted values in the error (they could be personal data or an attack)", () => {
    const r = parse(b64(payload({ hostname: "PC-DA-MARIA<script>" })));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(JSON.stringify(r)).not.toMatch(/MARIA|script/);
  });
  it("turns hostile text into an error, never into data", () => {
    for (const s of ['{"__proto__":{"x":1}}', "[]", "null", "123", '"texto"']) expect(parse(b64(s)).ok, s).toBe(false);
  });
});

describe("canonicalJson matches the worker (sorted keys, compact, same as Python's canonical_sha256)", () => {
  it("sorts keys at every level and keeps null and booleans", () => {
    expect(canonicalJson({ b: 1, a: { d: null, c: true } })).toBe('{"a":{"c":true,"d":null},"b":1}');
  });
  it("is the string the database hashes, identical to Python's json.dumps(sort_keys=True, separators=(',', ':'))", () => {
    const r = parse(b64(payload()));
    expect(r.ok && r.summaryText).toBe(
      '{"machine":{"av_active":true,"av_age_days":0,"bitlocker":null,"is_laptop":true,"last_update_days":3,"os_supported":true,"user_is_local_admin":false}}',
    );
  });
});
