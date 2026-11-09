"use client";

import { type ReactNode, useState } from "react";
import { AutoRefresh } from "@/app/resultado/auto-refresh";
import { shouldRevealDashboard } from "@/lib/processing";
import { ProcessingScreen } from "./processing-screen";

// Holds the dashboard back while the report is being built. If the person watched the wait, the animation runs to
// its end even when the real report arrives earlier; on a normal visit (report already there) nothing is held.
// Both branches of the dashboard layout render this same component, so its state survives the router refreshes.
export function ProcessingGate({
  ready,
  failed,
  failedUi,
  children,
}: {
  ready: boolean;
  failed: boolean;
  failedUi: ReactNode;
  children: ReactNode;
}) {
  const [wasWaiting] = useState(!ready); // true only when this visit started while the report was still being built
  const [animationDone, setAnimationDone] = useState(false);

  if (failed) {
    return (
      <main id="conteudo" className="flex flex-1 items-center justify-center bg-surface px-4 py-12">
        {failedUi}
      </main>
    );
  }

  if (!shouldRevealDashboard({ ready, wasWaiting, animationDone })) {
    return (
      <main id="conteudo" className="flex flex-1 items-center justify-center bg-surface px-4 py-12">
        {!ready && <AutoRefresh everyMs={1500} />}
        <ProcessingScreen reportReady={ready} onFinished={() => setAnimationDone(true)} />
      </main>
    );
  }

  return <>{children}</>;
}
