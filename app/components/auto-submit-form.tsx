"use client";

import { useEffect, useRef } from "react";

/**
 * Hidden form that POSTs the signed request to FIUU's hosted payment page as soon as
 * it mounts. A POST keeps the buyer's details out of the URL. The visible button is
 * the fallback when JavaScript is off or the auto-submit is blocked.
 */
export function AutoSubmitForm({ action, fields }: { action: string; fields: Record<string, string> }) {
  const formRef = useRef<HTMLFormElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    // Guard against React Strict Mode running effects twice in development.
    if (submitted.current) return;
    submitted.current = true;
    formRef.current?.submit();
  }, []);

  return (
    <form ref={formRef} method="POST" action={action}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white shadow-sm hover:bg-emerald-700"
      >
        Continue to FIUU
      </button>
    </form>
  );
}
