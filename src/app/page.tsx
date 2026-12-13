"use client";

import React, { useCallback, useState, useSyncExternalStore } from "react";
import { OpeningSequence } from "@/components/OpeningSequence";
import { FeaturedMovieHero } from "@/components/FeaturedMovieHero";

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getClientSnapshot(): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    return localStorage.getItem("cineverse-intro-seen") !== "1";
  } catch {
    return true;
  }
}

function getServerSnapshot(): null {
  return null;
}

export default function HomePage() {
  const initialShouldPlay = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  );
  const [introDone, setIntroDone] = useState(false);

  const showIntro = initialShouldPlay === true && !introDone;

  const handleComplete = useCallback(() => {
    try {
      localStorage.setItem("cineverse-intro-seen", "1");
    } catch {
      // Private browsing can deny storage. The in-memory skip still works.
    }
    setIntroDone(true);
  }, []);

  return (
    <>
      <FeaturedMovieHero />
      {showIntro && <OpeningSequence onComplete={handleComplete} />}
    </>
  );
}
