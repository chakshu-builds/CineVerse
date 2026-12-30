"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { SeatSelectionCard } from "@/features/theatre/components/AuditoriumOverlay";
import styles from "./screenx.module.css";

export function ScreenXSeatCard(props: ComponentProps<typeof SeatSelectionCard>) {
  const [compact, setCompact] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!props.inPov) return;
    let timer: number;
    const wake = () => {
      if (host.current?.dataset.compact === "true") setCompact(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!host.current?.querySelector(":focus-visible")) setCompact(true);
      }, 4200);
    };
    const events = ["pointermove", "pointerdown", "keydown", "wheel", "focusout"];
    events.forEach(type => window.addEventListener(type, wake, { passive: true }));
    timer = window.setTimeout(() => {
      if (!host.current?.querySelector(":focus-visible")) setCompact(true);
    }, 4200);
    return () => {
      window.clearTimeout(timer);
      events.forEach(type => window.removeEventListener(type, wake));
    };
  }, [props.inPov, props.seat.id]);

  return (
    <div ref={host} className={styles.card} data-compact={props.inPov && compact}>
      <SeatSelectionCard {...props} />
    </div>
  );
}
