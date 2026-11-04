"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { groupOf, openGroups, SOS_ITEM, visibleGroups } from "@/lib/nav";
import { REVEAL_EVENT } from "./onboarding-tour";
import { Icon } from "./ui";

const SAVED_KEY = "sentinela:nav-open:v1";

export function SidebarNav({ variant, plan, isPartner = false }: { variant: "side" | "top"; plan: string; isPartner?: boolean }) {
  const path = usePathname();
  const groups = visibleGroups(plan, isPartner);
  const active = (href: string) => (href === "/painel" ? path === "/painel" : path.startsWith(href));
  const [open, setOpen] = useState<string[]>(() => openGroups(groups, path, null));

  // Remember which groups the person keeps open on this browser; the group of the current page always opens.
  useEffect(() => {
    let saved: string[] | null = null;
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_KEY) ?? "null");
      saved = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : null;
    } catch {
      saved = null;
    }
    setOpen(openGroups(groups, path, saved));
  }, [path, plan, isPartner]); // eslint-disable-line react-hooks/exhaustive-deps

  // The tutorial asks for the group of the item it is about to highlight.
  useEffect(() => {
    const reveal = (e: Event) => {
      const title = groupOf(groups, String((e as CustomEvent).detail));
      if (title) setOpen((o) => (o.includes(title) ? o : [...o, title]));
    };
    document.addEventListener(REVEAL_EVENT, reveal);
    return () => document.removeEventListener(REVEAL_EVENT, reveal);
  }, [groups]);

  function toggle(title: string) {
    setOpen((o) => {
      const next = o.includes(title) ? o.filter((t) => t !== title) : [...o, title];
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        /* nothing to do */
      }
      return next;
    });
  }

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
    <nav aria-label="Painel" className="mt-5 flex-1 space-y-2 overflow-y-auto">
      {groups.map((g) => {
        const expanded = open.includes(g.title);
        return (
        <div key={g.title}>
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => toggle(g.title)}
            className="flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-[11px] font-semibold uppercase tracking-widest text-ice/60 transition hover:bg-white/5 hover:text-white"
          >
            {g.title}
            <svg viewBox="0 0 24 24" className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          <div className={`mt-0.5 space-y-0.5 ${expanded ? "" : "hidden"}`}>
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
        );
      })}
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
