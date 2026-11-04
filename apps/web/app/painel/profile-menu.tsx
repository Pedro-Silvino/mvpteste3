"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { signOut } from "@/app/auth/actions";
import { PROFILE_LINKS } from "@/lib/nav";
import { TourButton } from "./onboarding-tour";

type Props = {
  label: string;
  subtitle: string;
  anonymous: boolean;
  links?: readonly { href: string; label: string }[];
  extra?: ReactNode;
  placement: "up" | "down";
  tone: "dark" | "light";
};

const ITEM = "flex min-h-11 w-full items-center rounded-lg px-3 py-2 text-left text-sm font-semibold text-n1 hover:bg-ice";

// Profile menu: avatar + hamburger. Holds the account actions so the sidebar stays clean.
export function ProfileMenu({ label, subtitle, anonymous, placement, tone, links = PROFILE_LINKS, extra }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const initial = (label.trim()[0] ?? "?").toUpperCase();
  const trigger =
    tone === "dark"
      ? "w-full border border-white/25 bg-white/10 text-white hover:bg-white/15"
      : "border border-line bg-white text-n1 hover:bg-ice";

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition ${trigger}`}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-teal-strong text-sm font-bold text-white" aria-hidden>
          {initial}
        </span>
        {tone === "dark" && <span className="min-w-0 flex-1 truncate text-left">{label}</span>}
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        <span className="sr-only">Menu do perfil</span>
      </button>

      {open && (
        <div
          role="menu"
          className={`absolute z-40 w-72 rounded-2xl border border-line bg-white p-2 text-n1 shadow-xl ${
            placement === "up" ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2"
          }`}
        >
          <div className="px-3 py-2">
            <p className="truncate text-sm font-bold">{label}</p>
            <p className="text-xs text-muted">{subtitle}</p>
          </div>
          <div className="my-1 h-px bg-line" />

          {anonymous && (
            <>
              <a href="/conta" role="menuitem" className="btn-primary my-1 w-full">
                Salvar minha conta
              </a>
              <p className="px-3 pb-2 text-xs text-muted">Sem e-mail e senha, este painel fica só neste navegador.</p>
            </>
          )}

          {links.map((l) => (
            <Link key={l.href} href={l.href} role="menuitem" onClick={() => setOpen(false)} className={ITEM}>
              {l.label}
            </Link>
          ))}
          {extra}
          <TourButton className={ITEM} />
          <div className="my-1 h-px bg-line" />
          <form action={signOut}>
            <button role="menuitem" className={`${ITEM} text-red-700 hover:bg-red-50`}>
              Sair
            </button>
          </form>
          {anonymous && <p className="px-3 pb-2 text-xs text-muted">Conta não salva: ao sair, este painel se perde.</p>}
        </div>
      )}
    </div>
  );
}
