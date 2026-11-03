import { describe, expect, it } from "vitest";
import { inviteLinks } from "./partner-invite";

describe("inviteLinks", () => {
  const msg = "Olá! Faça o diagnóstico: https://app.exemplo.com/comecar?p=abc-123";
  it("builds a WhatsApp link with the encoded message", () => {
    const { whatsapp } = inviteLinks(msg);
    expect(whatsapp.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(whatsapp.split("text=")[1])).toBe(msg);
  });
  it("builds an e-mail link with subject and body, without a recipient", () => {
    const { email } = inviteLinks(msg);
    expect(email.startsWith("mailto:?subject=")).toBe(true);
    const params = new URLSearchParams(email.slice("mailto:?".length));
    expect(params.get("body")).toBe(msg);
    expect(params.get("subject")).toContain("Diagnóstico gratuito");
  });
});
