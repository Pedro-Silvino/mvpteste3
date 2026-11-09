import Link from "next/link";
import { resolveProfile } from "@/lib/profiles";
import { createClient } from "@/lib/supabase/server";
import { Card } from "./ui";

// Shortcuts by destination profile (E1). Soft read: no profile, or a database without the column, shows nothing.
export async function ProfileShortcuts({ orgId }: { orgId: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("organizations").select("profile").eq("id", orgId).maybeSingle();
  const profile = error ? null : resolveProfile(data?.profile);
  if (!profile || profile.shortcuts.length === 0) return null;
  return (
    <Card className="mb-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Atalhos · {profile.label}</p>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {profile.shortcuts.map((s) => (
          <Link key={s.href} href={s.href} className="link tap text-sm font-semibold">
            {s.label}
          </Link>
        ))}
      </div>
    </Card>
  );
}
