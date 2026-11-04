import type { ReactNode } from "react";

// Line icons (24x24) for the SOS options. Decorative: the label next to each one carries the meaning.
const PATHS: Record<string, ReactNode> = {
  incident: (
    <>
      <path d="M12 3l8 3v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6l8-3z" strokeLinejoin="round" />
      <path d="M12 8v5M12 16h.01" strokeLinecap="round" />
    </>
  ),
  training: (
    <>
      <path d="M2 9l10-5 10 5-10 5L2 9z" strokeLinejoin="round" />
      <path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" strokeLinecap="round" />
    </>
  ),
  audit: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="M21 21l-4.5-4.5M8.5 11l2 2 3.5-4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  consulting: (
    <>
      <path d="M4 5h16v11H9l-5 4V5z" strokeLinejoin="round" />
      <path d="M8 9h8M8 12h5" strokeLinecap="round" />
    </>
  ),
  ransomware: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3M12 15v2" strokeLinecap="round" />
    </>
  ),
  conta: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M17 8l4 4M21 8l-4 4" strokeLinecap="round" />
    </>
  ),
  fraude: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M3 10h18M7 15h3" strokeLinecap="round" />
    </>
  ),
  vazamento: (
    <>
      <ellipse cx="11" cy="6" rx="7" ry="3" />
      <path d="M4 6v6c0 1.7 3.1 3 7 3M4 12v5c0 1.7 3.1 3 7 3M18 6v3" strokeLinecap="round" />
      <path d="M18 13c-1.5 2-2.5 3-2.5 4.5a2.5 2.5 0 005 0C20.5 16 19.5 15 18 13z" strokeLinejoin="round" />
    </>
  ),
  site: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" strokeLinecap="round" />
    </>
  ),
  dispositivo: (
    <>
      <rect x="5" y="5" width="14" height="10" rx="1.5" />
      <path d="M2 19h20" strokeLinecap="round" />
    </>
  ),
  outro: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 115 0c0 1.5-2.5 2-2.5 3.5M12 17h.01" strokeLinecap="round" />
    </>
  ),
  check: <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />,
};

export function SosIcon({ name, className = "h-6 w-6" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden>
      {PATHS[name] ?? PATHS.outro}
    </svg>
  );
}
