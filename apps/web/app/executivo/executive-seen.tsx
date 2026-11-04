"use client";

import { useEffect } from "react";

// Marks the executive report as seen on this browser, so the dashboard stops sending the person here after the first time.
export function ExecutiveSeen({ orgId }: { orgId: string }) {
  useEffect(() => {
    try {
      localStorage.setItem(`sentinela:exec-report:v1:${orgId}`, "1");
    } catch {
      /* nothing to do */
    }
  }, [orgId]);
  return null;
}
