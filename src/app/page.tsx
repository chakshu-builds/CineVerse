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
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

  const showIntro = initialShouldPlay !== false && !introDone;

  const handleComplete = useCallback(() => {
    setIntroDone(true);
  }, []);

  return (
    <>
      <FeaturedMovieHero />
      {showIntro && <OpeningSequence onComplete={handleComplete} />}
    </>
  );
}
