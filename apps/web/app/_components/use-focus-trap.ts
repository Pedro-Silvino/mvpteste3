"use client";

import { type RefObject, useEffect } from "react";
import { FOCUSABLE, trapTarget } from "@/lib/focus-trap";

// While `open`, Tab and Shift+Tab stay inside `ref`; on close, focus goes back to what had it before opening.
export function useFocusTrap(open: boolean, ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const target = trapTarget(e.shiftKey, items, active);
      if (target) {
        e.preventDefault();
        target.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, [open, ref]);
}
