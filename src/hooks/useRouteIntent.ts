"use client";

import { useCallback, useRef } from "react";
import { useRouter } from "next/navigation";

export function useRouteIntent() {
  const router = useRouter();
  const pending = useRef(new Map<string, number>());

  return useCallback((href: string) => {
    if ((pending.current.get(href) ?? 0) > Date.now()) return;
    if (((navigator as Navigator & { connection?: { saveData?: boolean } }).connection)?.saveData) return;
    if (pending.current.size >= 32) {
      const oldest = pending.current.keys().next().value;
      if (oldest !== undefined) pending.current.delete(oldest);
    }
    const expiry = Date.now() + 30_000;
    pending.current.set(href, expiry);
    router.prefetch(href, {
      onInvalidate: () => {
        if (pending.current.get(href) === expiry) pending.current.delete(href);
      },
    });
  }, [router]);
}
