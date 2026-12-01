import { describe, expect, it } from "vitest";
import { passwordLeakStatus } from "./leaked-password";

async function sha1(password: string) {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0").toUpperCase()).join("");
}

describe("passwordLeakStatus", () => {
  it("flags a suffix present in the range response and ignores the rest", async () => {
    const hex = await sha1("senha-vazada");
    const fetchImpl = (async () => new Response(`${hex.slice(5)}:12\nABCDEF:1\n`)) as typeof fetch;
    expect(await passwordLeakStatus("senha-vazada", fetchImpl)).toBe("leaked");
    const miss = (async () => new Response("ABCDEF:1\n")) as typeof fetch;
    expect(await passwordLeakStatus("senha-vazada", miss)).toBe("clean");
  });

  it("does not accept the password when the check cannot run", async () => {
    const down = (async () => new Response("nope", { status: 503 })) as typeof fetch;
    expect(await passwordLeakStatus("qualquer", down)).toBe("unavailable");
    const boom = (async () => {
      throw new Error("network");
    }) as typeof fetch;
    expect(await passwordLeakStatus("qualquer", boom)).toBe("unavailable");
  });
});
