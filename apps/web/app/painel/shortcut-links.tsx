import Link from "next/link";
import type { Shortcut } from "@/lib/nav";
import { Card } from "./ui";

// Row of shortcuts at the top of a page whose siblings left the sidebar (see lib/nav.ts).
export function ShortcutLinks({ title, items }: { title: string; items: readonly Shortcut[] }) {
  return (
    <Card>
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
      <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="tap block rounded-lg border border-line px-3 py-2 hover:bg-ice/60">
              <span className="block text-sm font-semibold text-n1">{s.label}</span>
              <span className="block text-xs text-muted">{s.hint}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
