"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";
import { turnstileSiteKey } from "@/lib/turnstile";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Cloudflare Turnstile check. Renders nothing until NEXT_PUBLIC_TURNSTILE_SITE_KEY is set.
// Inside a <form> the widget adds the hidden field `cf-turnstile-response` by itself (server actions read it);
// client forms get the token through onToken. A token works once: bump `resetKey` after each attempt.
export function TurnstileWidget({ onToken, resetKey = 0 }: { onToken?: (token: string | null) => void; resetKey?: number }) {
  const siteKey = turnstileSiteKey();
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [ready, setReady] = useState(() => typeof window !== "undefined" && !!window.turnstile);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!siteKey || !ready || !box.current || widgetId.current) return;
    const api = window.turnstile;
    if (!api) return;
    widgetId.current = api.render(box.current, {
      sitekey: siteKey,
      callback: (token: string) => onTokenRef.current?.(token),
      "expired-callback": () => onTokenRef.current?.(null),
      "error-callback": () => onTokenRef.current?.(null),
    });
    return () => {
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = null;
    };
  }, [siteKey, ready]);

  useEffect(() => {
    if (resetKey > 0 && widgetId.current) {
      window.turnstile?.reset(widgetId.current);
      onTokenRef.current?.(null);
    }
  }, [resetKey]);

  if (!siteKey) return null;
  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setReady(true)} />
      <div ref={box} className="min-h-[65px]" data-testid="turnstile-box" />
    </>
  );
}
