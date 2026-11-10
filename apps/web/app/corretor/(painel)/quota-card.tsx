import Link from "next/link";
import { Card } from "@/app/painel/ui";
import { limitErrorMessage, quotaSentence, type Quota } from "@/lib/limits";
import type { createClient } from "@/lib/supabase/server";

// What is left of the plan for client analyses, or why the partner features are blocked (E2). Soft read: no card if the call fails.
export async function QuotaCard({ supabase, ownerOrg }: { supabase: Awaited<ReturnType<typeof createClient>>; ownerOrg: string | null }) {
  if (!ownerOrg) return null;
  const { data, error } = await supabase.rpc("analysis_quota", { p_owner: ownerOrg });
  if (error || !data) return null;
  const q = data as unknown as Quota;
  return (
    <Card>
      {q.configured ? (
        <p className="text-sm text-n1">{quotaSentence(q)}</p>
      ) : (
        <p className="text-sm text-n1">
          {limitErrorMessage("config_required")}{" "}
          <Link href="/painel/configuracao" className="link font-semibold">
            Configurar agora
          </Link>
        </p>
      )}
    </Card>
  );
}
