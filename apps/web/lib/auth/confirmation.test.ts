import { describe, expect, it } from "vitest";
import { emailConfirmationPending } from "./confirmation";

describe("emailConfirmationPending", () => {
  it("waits while Supabase holds the address in new_email", () => {
    expect(emailConfirmationPending({ email: null, new_email: "a@b.com", email_confirmed_at: null }, "A@b.com")).toBe(true);
  });

  it("waits when the address is saved but not confirmed yet", () => {
    expect(emailConfirmationPending({ email: "a@b.com", email_confirmed_at: null }, "a@b.com")).toBe(true);
  });

  it("lets a confirmed address through", () => {
    expect(emailConfirmationPending({ email: "a@b.com", email_confirmed_at: "2026-11-01T00:00:00Z" }, "a@b.com")).toBe(false);
  });
});
