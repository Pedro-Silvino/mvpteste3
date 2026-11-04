"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

const key = (orgId: string) => `sentinela:exec-report:v1:${orgId}`;

// Right after the diagnostic finishes, the first visit to the dashboard opens the executive report once.
export function FirstReportRedirect({ orgId }: { orgId: string }) {
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    let seen = true;
    try {
      seen = localStorage.getItem(key(orgId)) === "1";
    } catch {
      seen = true; // without storage we would redirect on every visit: better not to
    }
    if (path === "/painel/executivo") {
      try {
        localStorage.setItem(key(orgId), "1");
      } catch {
        /* nothing to do */
      }
      return;
    }
    if (path === "/painel" && !seen) router.replace("/painel/executivo");
  }, [orgId, path, router]);
  return null;
}
