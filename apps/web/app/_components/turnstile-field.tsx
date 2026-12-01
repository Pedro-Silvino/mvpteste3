"use client";

import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Renders nothing when NEXT_PUBLIC_TURNSTILE_SITE_KEY is empty. Writes the token into a hidden
// field named captchaToken and, when given, calls onToken for client-side auth calls.
export function TurnstileField({ onToken }: { onToken?: (token: string) => void }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  const box = useRef<HTMLDivElement>(null);
  const hidden = useRef<HTMLInputElement>(null);
  const onTokenRef = useRef(onToken);
  onTokenRef.current = onToken;

  useEffect(() => {
    if (!siteKey || !box.current) return;
    let widgetId: string | undefined;
    let script: HTMLScriptElement | null = null;
    const setToken = (token: string) => {
      if (hidden.current) hidden.current.value = token;
      onTokenRef.current?.(token);
    };
    const render = () => {
      if (!box.current || !window.turnstile || widgetId) return;
      widgetId = window.turnstile.render(box.current, {
        sitekey: siteKey,
        callback: setToken,
        "expired-callback": () => setToken(""),
        "error-callback": () => setToken(""),
      });
    };
    if (window.turnstile) render();
    else {
      script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = render;
      document.head.appendChild(script);
    }
    return () => {
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey]);

  if (!siteKey) return null;
  return (
    <div>
      <div ref={box} />
      <input ref={hidden} type="hidden" name="captchaToken" defaultValue="" />
    </div>
  );
}
