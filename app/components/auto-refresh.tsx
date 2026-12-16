"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Re-renders the server page every few seconds while the order is still pending. */
export function AutoRefresh({ intervalMs = 3000, maxAttempts = 40 }: { intervalMs?: number; maxAttempts?: number }) {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (attempts >= maxAttempts) return;
    const id = setTimeout(() => {
      router.refresh();
      setAttempts((n) => n + 1);
    }, intervalMs);
    return () => clearTimeout(id);
  }, [attempts, intervalMs, maxAttempts, router]);

  return (
    <p className="text-sm text-zinc-500" aria-live="polite">
      {attempts < maxAttempts
        ? "Waiting for FIUU to confirm. This page updates automatically."
        : "Still waiting. Refresh the page later to see the final status."}
    </p>
  );
}
