"use client";

import { bindNativeTrailer } from "@/lib/media/nativeTrailer";
import { useEffect, useRef, useState, type RefObject } from "react";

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
  const frameRequest = useRef<number | null>(null);
  const hasFrame = useRef(false);
  const preview = previewWindows[movieId];

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const release = bindNativeTrailer(video, source);
    return () => {
      if (frameRequest.current !== null) video.cancelVideoFrameCallback?.(frameRequest.current);
      frameRequest.current = null;
      release();
    };
  }, [source, videoRef]);

  return (
    <video
      ref={videoRef}
      muted={muted}
      loop
      playsInline
      preload="auto"
      aria-hidden="true"
      onLoadedMetadata={event => { if (preview) event.currentTarget.currentTime = preview.start; }}
      onCanPlay={event => {
        if (event.currentTarget.paused && playbackAllowed.current && !document.hidden) {
          void event.currentTarget.play().catch(() => {});
        }
      }}
      onPlaying={event => {
        if (hasFrame.current || frameRequest.current !== null) return;
        const video = event.currentTarget;
        const reveal = () => {
          frameRequest.current = null;
          hasFrame.current = true;
          setReady(true);
          onReady();
        };
        if (typeof video.requestVideoFrameCallback === "function") {
          frameRequest.current = video.requestVideoFrameCallback(reveal);
        } else {
          reveal();
        }
      }}
      onError={onError}
      onTimeUpdate={event => {
        if (preview && event.currentTarget.currentTime >= preview.end) {
          event.currentTarget.currentTime = preview.start;
        }
      }}
      className={"hero-native-video absolute inset-0 z-[4] h-full w-full object-cover object-center transition-opacity duration-500 " + (movieId === "king" ? "hero-native-video-king " : "") + (ready ? "opacity-100" : "opacity-0")}
    />
  );
}
