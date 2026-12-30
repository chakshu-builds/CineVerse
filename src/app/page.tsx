"use client";

import React, { useCallback, useState } from "react";
import { OpeningSequence } from "@/features/opening/OpeningSequence";
import { FeaturedMovieHero } from "@/features/home/FeaturedMovieHero";
import { HomeDiscoverySections } from "@/features/home/HomeDiscoverySections";
import type { CatalogueMovie } from "@/features/movies/catalogue";

let hasPlayedIntroInSession = false;

export default function HomePage() {
  const [showIntro, setShowIntro] = useState(() => !hasPlayedIntroInSession);
  const [selectedHeroMovie, setSelectedHeroMovie] =
    useState<CatalogueMovie | null>(null);

  const selectionRef = React.useRef<((movie: CatalogueMovie) => void) | null>(null);

  const handleComplete = useCallback(() => {
    hasPlayedIntroInSession = true;
    setShowIntro(false);
  }, []);

  const handleSelectHeroMovie = useCallback((movie: CatalogueMovie) => {
    if (movie.slug !== selectedHeroMovie?.slug) selectionRef.current?.(movie);
    setSelectedHeroMovie(movie);
    if (typeof window !== "undefined") {
      const prefersReduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      window.scrollTo({
        top: 0,
        behavior: prefersReduced ? "auto" : "smooth",
      });
    }
  }, [selectedHeroMovie?.slug]);

  const handleClearExternalMovie = useCallback(() => {
    setSelectedHeroMovie(null);
  }, []);

  return (
    <>
      <FeaturedMovieHero
        selectionRef={selectionRef}
        externalMovie={selectedHeroMovie}
        onClearExternalMovie={handleClearExternalMovie}
        onSelectExternalMovie={handleSelectHeroMovie}
      />
      <HomeDiscoverySections onSelectHeroMovie={handleSelectHeroMovie} />
      {showIntro && <OpeningSequence onComplete={handleComplete} />}
    </>
  );
}
