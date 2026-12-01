"use server";

import { passwordLeakStatus, type LeakStatus } from "@/lib/auth/leaked-password";

// The password is hashed here and only a 5-character prefix is sent to HIBP. Nothing is logged.
export async function checkPasswordLeak(password: string): Promise<LeakStatus> {
  if (typeof password !== "string" || password.length < 8 || password.length > 200) return "unavailable";
  return passwordLeakStatus(password);
}
