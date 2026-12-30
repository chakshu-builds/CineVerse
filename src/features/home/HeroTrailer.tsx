"use client";

import { bindNativeTrailer } from "@/lib/media/nativeTrailer";
import { useEffect, useState, type RefObject } from "react";

const previewWindows: Record<string, { start: number; end: number }> = {
  ramayana: { start: 27, end: 55 },
  king: { start: 31, end: 61 },
  doomsday: { start: 67, end: 101 },
};

interface HeroTrailerProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  source: string;
  movieId: string;
  muted: boolean;
  playbackAllowed: RefObject<boolean>;
  onReady: () => void;
  onError: () => void;
}

export function HeroTrailer({ videoRef, source, movieId, muted, playbackAllowed, onReady, onError }: HeroTrailerProps) {
  const [ready, setReady] = useState(false);
  const preview = previewWindows[movieId];

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    return bindNativeTrailer(video, source);
  }, [source, videoRef]);

  return (
    <video
      ref={videoRef}
      muted={muted}
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      onLoadedMetadata={event => { if (preview) event.currentTarget.currentTime = preview.start; }}
      onCanPlay={event => {
        if (playbackAllowed.current && !document.hidden) {
          void event.currentTarget.play().catch(() => {});
        }
      }}
      onPlaying={() => { setReady(true); onReady(); }}
      onError={onError}
      onTimeUpdate={event => {
        if (preview && event.currentTarget.currentTime >= preview.end) {
          event.currentTarget.currentTime = preview.start;
        }
      }}
      style={movieId === "king" ? { transform: "scale(1.35)", transformOrigin: "center center" } : undefined}
      className={"absolute inset-0 z-[4] h-full w-full object-cover object-center transition-opacity duration-500 " + (ready ? "opacity-100" : "opacity-0")}
    />
  );
}
