"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type RefObject } from "react";

function subscribeScroll(notify: () => void) {
  window.addEventListener("scroll", notify, { passive: true });
  return () => window.removeEventListener("scroll", notify);
}

export function useScrolledPast(threshold: number) {
  return useSyncExternalStore(subscribeScroll, () => window.scrollY > threshold, () => false);
}

export function useScrollBounds(ref: RefObject<HTMLDivElement | null>, itemCount?: number) {
  const [bounds, setBounds] = useState({ canPrev: false, canNext: false });
  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const canPrev = el.scrollLeft > 4;
    const canNext = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setBounds(prev => prev.canPrev === canPrev && prev.canNext === canNext
      ? prev : { canPrev, canNext });
  }, [ref]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [ref, update, itemCount]);

  return { ...bounds, update };
}
