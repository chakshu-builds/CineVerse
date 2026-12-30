"use client";

import React, { useEffect, useRef, useState } from "react";
import { Play, X } from "lucide-react";
import type { CatalogueMovie, CataloguePrimaryTrailer } from "@/features/movies/catalogue";
import { isFeaturedTrailerPath } from "@/lib/media/trailers";
import { attachVideoStream, type VideoStream } from "@/lib/media/videoStream";

export interface TrailerPlayerProps {
  title: string;
  posterSrc?: string | null;
  localSrc?: string | null;
  trailer?: CataloguePrimaryTrailer | null;
  /** Attempts unmuted playback after explicit user interaction (e.g. clicking Watch Trailer). */
  autoPlay?: boolean;
  className?: string;
}

/**
 * Reusable 16:9 trailer player supporting local MP4, existing HLS manifests,
 * and official YouTube nocookie embeds. Only loads media when mounted.
 */
export function TrailerPlayer(props: TrailerPlayerProps) {
  return <TrailerSource key={props.localSrc || props.trailer?.embedUrl} {...props} />;
}

function TrailerSource({
  title,
  posterSrc,
  localSrc,
  trailer,
  autoPlay = true,
  className = "",
}: TrailerPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<VideoStream | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const isYouTube = Boolean(!localSrc && trailer?.embedUrl);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !localSrc) return;

    streamRef.current = attachVideoStream(
      video,
      localSrc,
      () => {
        setLoading(false);
        if (autoPlay) {
          video.muted = false;
          video.play().catch(() => {
            video.muted = true;
            video.play().catch(() => {});
          });
        }
      },
      () => {
        setLoading(false);
        setFailed(true);
      },
      { preferHighQuality: true }
    );

    return () => {
      streamRef.current?.dispose();
      streamRef.current = null;
    };
  }, [localSrc, autoPlay]);

  if (!localSrc && !trailer?.embedUrl) {
    return (
      <div
        className={`relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden bg-[#080808] text-center ${className}`.trim()}
      >
        {posterSrc && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={posterSrc}
            alt={title}
            className="absolute inset-0 h-full w-full object-cover opacity-20"
          />
        )}
        <div className="relative z-10 px-6">
          <p className="font-display text-2xl text-[#F4EEE4]">
            Trailer Unavailable
          </p>
          <p className="mt-1.5 font-sans text-sm text-[#A39C94]">
            No official trailer is currently available for {title}.
          </p>
        </div>
      </div>
    );
  }

  if (isYouTube && trailer?.embedUrl) {
    const sep = trailer.embedUrl.includes("?") ? "&" : "?";
    const embedSrc = `${trailer.embedUrl}${sep}playsinline=1${autoPlay ? "&autoplay=1" : ""}`;
    return (
      <div
        className={`relative aspect-video w-full overflow-hidden bg-[#080808] ${className}`.trim()}
      >
        {loading && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#080808]">
            <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#C6A36B]/30 border-t-[#C6A36B]" />
          </div>
        )}
        <iframe
          src={embedSrc}
          title={`${title} — ${trailer.title}`}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setLoading(false)}
          className="h-full w-full border-0"
        />
      </div>
    );
  }

  if (failed) {
    if (posterSrc && localSrc && isFeaturedTrailerPath(localSrc)) {
      return (
        <div className={"relative aspect-video w-full overflow-hidden bg-[#080808] " + className}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={posterSrc} alt={title} className="h-full w-full object-contain" />
        </div>
      );
    }
    return (
      <div
        className={`relative flex aspect-video w-full flex-col items-center justify-center overflow-hidden bg-[#080808] text-center ${className}`.trim()}
      >
        <p className="font-display text-2xl text-[#F4EEE4]">
          Playback Interrupted
        </p>
        <p className="mt-1.5 font-sans text-sm text-[#A39C94]">
          Unable to play the trailer stream for {title}.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden bg-[#080808] ${className}`.trim()}
    >
      {loading && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#080808]/60">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-[#C6A36B]/30 border-t-[#C6A36B]" />
        </div>
      )}
      <video
        key={localSrc ?? "trailer"}
        ref={videoRef}
        poster={posterSrc ?? undefined}
        controls
        playsInline
        preload="metadata"
        onLoadedData={() => setLoading(false)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

export interface TrailerModalProps {
  open: boolean;
  title: string;
  posterSrc?: string | null;
  localSrc?: string | null;
  trailer?: CataloguePrimaryTrailer | null;
  onClose: () => void;
}

/**
 * Fullscreen black-background modal for trailer playback.
 * Unmounts TrailerPlayer completely when closed so playback/audio stop immediately.
 */
export function TrailerModal({
  open,
  title,
  posterSrc,
  localSrc,
  trailer,
  onClose,
}: TrailerModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.dispatchEvent(new CustomEvent("cineverse:trailer-modal", { detail: { open: true } }));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      window.dispatchEvent(new CustomEvent("cineverse:trailer-modal", { detail: { open: false } }));
    };
  }, [open, onClose]);

  if (!open) return null;

  const youtubeWatchUrl = trailer?.videoKey
    ? `https://www.youtube.com/watch?v=${encodeURIComponent(trailer.videoKey)}`
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} Trailer`}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center bg-black p-4 sm:p-8"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-6xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-4">
          <h3 className="truncate font-display text-xl text-[#F4EEE4] sm:text-2xl">
            {title}
          </h3>
          <div className="flex shrink-0 items-center gap-2.5">
            {youtubeWatchUrl && !localSrc && (
              <a
                href={youtubeWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="cv-focus-ring inline-flex h-9 items-center rounded-full border border-[#C6A36B]/45 px-3.5 font-sans text-xs font-medium text-[#C6A36B] transition-colors hover:border-[#C6A36B] hover:text-[#F4EEE4]"
              >
                Open on YouTube
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close trailer"
              className="cv-focus-ring inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#F4EEE4]/30 bg-black/60 text-[#F4EEE4] transition-colors hover:border-[#C6A36B] hover:text-[#C6A36B]"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <TrailerPlayer
          title={title}
          posterSrc={posterSrc}
          localSrc={localSrc}
          trailer={trailer}
          autoPlay
          className="rounded-[6px] border border-[#F4EEE4]/10"
        />
      </div>
    </div>
  );
}

/**
 * Reusable Watch Trailer action button for Movie Details pages.
 * Renders only when a local or embedded trailer is available.
 */
export function WatchTrailerButton({
  movie,
  className = "",
}: {
  movie: Pick<CatalogueMovie, "title" | "backdrop" | "poster" | "localTrailerSrc" | "trailer">;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  if (!movie.localTrailerSrc && !movie.trailer?.embedUrl) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`cv-focus-ring inline-flex h-[50px] cursor-pointer items-center justify-center gap-2.5 rounded-[6px] border border-[#C6A36B]/70 bg-transparent px-6 font-sans text-[15px] font-medium text-[#F4EEE4] transition-colors duration-200 hover:bg-[#C6A36B]/15 ${className}`.trim()}
      >
        <Play className="h-4 w-4 fill-current" strokeWidth={1.6} />
        <span>Watch Trailer</span>
      </button>

      <TrailerModal
        open={open}
        title={movie.title}
        posterSrc={movie.backdrop ?? movie.poster}
        localSrc={movie.localTrailerSrc}
        trailer={movie.trailer}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
