"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SOS_ITEM, visibleGroups } from "@/lib/nav";
import { Icon } from "./ui";

export function SidebarNav({ variant, plan, isPartner = false }: { variant: "side" | "top"; plan: string; isPartner?: boolean }) {
  const path = usePathname();
  const groups = visibleGroups(plan, isPartner);
  const active = (href: string) => (href === "/painel" ? path === "/painel" : path.startsWith(href));

  if (variant === "top") {
    const items = [...groups.flatMap((g) => g.items), SOS_ITEM];
    return (
      <nav aria-label="Painel" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:hidden">
        {items.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            aria-current={active(i.href) ? "page" : undefined}
            data-tour={i.href}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
              active(i.href) ? "bg-n1 text-white" : "bg-white text-n3 hover:bg-ice"
            }`}
          >
            <Icon name={i.icon} className="h-4 w-4" />
            {i.label}
          </Link>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Painel" className="mt-6 flex-1 space-y-5 overflow-y-auto">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="px-3 text-[11px] font-semibold uppercase tracking-widest text-ice/50">{g.title}</p>
          <div className="mt-1.5 space-y-0.5">
            {g.items.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                aria-current={active(i.href) ? "page" : undefined}
                data-tour={i.href}
                className={`flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  active(i.href) ? "bg-white/10 text-white shadow-inner" : "text-ice/75 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon name={i.icon} />
                {i.label}
                {active(i.href) && <span aria-hidden className="ml-auto h-1.5 w-1.5 rounded-full bg-sky" />}
              </Link>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );
}

// Emergency button: always visible at the bottom of the sidebar.
export function SosLink() {
  const path = usePathname();
  return (
    <Link
      href={SOS_ITEM.href}
      data-tour={SOS_ITEM.href}
      aria-current={path.startsWith(SOS_ITEM.href) ? "page" : undefined}
      className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-500"
    >
      <Icon name={SOS_ITEM.icon} className="h-4 w-4" />
      SOS — preciso de ajuda
    </Link>
  );
}
