"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { getCheckoutSession } from "@/services/checkoutService";

export function useCheckout() {
  const [{ session, expired: initiallyExpired }] = useState(getCheckoutSession);
  const [expired, setExpired] = useState(initiallyExpired);
  const expiresAt = session?.expiresAt;
  const subscribe = useCallback((notify: () => void) => {
    if (!expiresAt) return () => {};
    const timer = window.setInterval(notify, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  const remainingSec = useSyncExternalStore(
    subscribe,
    () => expiresAt ? Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000)) : 420,
    () => 420
  );

  return { session, expired: expired || remainingSec === 0, remainingSec, setExpired };
}
