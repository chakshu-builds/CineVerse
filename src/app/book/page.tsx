"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  Check,
  Eye,
  LayoutGrid,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  X,
} from "lucide-react";
import { FEATURED_MOVIES, FeaturedMovie } from "@/data/featuredMovies";
import {
  DemoBookingRecord,
  EnrichedSeat,
  MOVIE_LANGUAGES,
  RawSeatRecord,
  SCREENING_DATES,
  SCREENING_TIMES,
  enrichSeat,
  getBaselineBookedSeatIds,
  getScreeningSlotKey,
  loadActiveHolds,
  loadSavedDemoBookings,
  saveActiveHolds,
  saveDemoBooking,
  validateAndComputeBookingTotal,
} from "@/data/bookingConfig";
import type {
  CameraPreset,
  CameraSample,
  ExportedLight,
  LightingMode,
} from "@/components/theatre/AuditoriumScene";
import { AccessibleSeatMap } from "@/components/theatre/AccessibleSeatMap";

const THEATRE_OPTIONS = [
  "PVR IMAX",
  "PVR 4DX",
  "Cinépolis VIP",
  "INOX Insignia",
  "Miraj Luxe",
] as const;

const AuditoriumScene = dynamic(
  () =>
    import("@/components/theatre/AuditoriumScene").then((m) => m.AuditoriumScene),
  { ssr: false }
);

class WebGLErrorBoundary extends React.Component<
  { onError: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onError: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function BookExperienceInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const movieParam = searchParams.get("movie") ?? "king";
  const screeningIdParam = searchParams.get("screeningId") ?? "";
  const guestsParam = Number(searchParams.get("guests") ?? "2");

  const selectedMovie: FeaturedMovie = useMemo(() => {
    return (
      FEATURED_MOVIES.find((m) => m.id === movieParam) ?? FEATURED_MOVIES[2]
    );
  }, [movieParam]);

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  // Theatre JSON datasets
  const [seats, setSeats] = useState<EnrichedSeat[]>([]);
  const [cameraSamples, setCameraSamples] = useState<CameraSample[]>([]);
  const [exportedLights, setExportedLights] = useState<ExportedLight[]>([]);
  const [assetsLoaded, setAssetsLoaded] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [viewMode, setViewMode] = useState<"3d" | "2d">("3d");

  // Screening state (with real calendar date & showtime selection)
  const todayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, []);
  const [dateId, setDateId] = useState<string>(todayIso);
  const [showtime, setShowtime] = useState<string>(SCREENING_TIMES[1]);
  const [theatre, setTheatre] = useState<string>(THEATRE_OPTIONS[0]);
  const language = (MOVIE_LANGUAGES[selectedMovie.id] ?? ["Hindi"])[0];

  const calendarDays = useMemo(() => {
    const base = new Date(`${todayIso}T12:00:00`);
    return Array.from({ length: 5 }, (_, idx) => {
      const dt = new Date(base);
      dt.setDate(base.getDate() + idx);
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, "0");
      const d = String(dt.getDate()).padStart(2, "0");
      return {
        iso: `${y}-${m}-${d}`,
        dayShort: idx === 0 ? "Today" : new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(dt),
        dateNum: d,
        monthShort: new Intl.DateTimeFormat("en-US", { month: "short" }).format(dt),
      };
    });
  }, [todayIso]);

  // Selection, backend holds & authoritative availability
  const [resolvedScreeningId, setResolvedScreeningId] = useState<string>("");
  const activeScreeningId = screeningIdParam || resolvedScreeningId;
  const [serverBookedIds, setServerBookedIds] = useState<Set<string> | null>(null);
  const [serverHeldIds, setServerHeldIds] = useState<Set<string> | null>(null);
  const [holdExpiresAt, setHoldExpiresAt] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [inspectedSeatId, setInspectedSeatId] = useState<string | null>(null);
  const [hoveredSeatId, setHoveredSeatId] = useState<string | null>(null);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [savedBookings, setSavedBookings] = useState<DemoBookingRecord[]>(() =>
    loadSavedDemoBookings()
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Resolve screeningId if not passed in URL, or when date/showtime changes
  useEffect(() => {
    if (screeningIdParam) return;
    let cancelled = false;
    fetch(`/api/screenings?movieId=${encodeURIComponent(selectedMovie.id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const list = (d.screenings ?? []) as Array<{
          id: string;
          screeningDate: string;
          showtime: string;
        }>;
        const match =
          list.find((s) => s.screeningDate === dateId && s.showtime === showtime) ??
          list[0];
        if (match) setResolvedScreeningId(match.id);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [screeningIdParam, selectedMovie.id, dateId, showtime]);

  const syncServerSeats = useCallback(async (screeningId: string) => {
    if (!screeningId) return;
    try {
      const res = await fetch(`/api/screenings/${encodeURIComponent(screeningId)}/seats`);
      if (!res.ok) return;
      const data = await res.json();
      const booked = new Set<string>();
      const heldOther = new Set<string>();
      const heldMine: string[] = [];

      for (const s of data.seats ?? []) {
        if (s.status === "BOOKED") booked.add(s.seatId);
        else if (s.status === "HELD") {
          if (s.heldByMe) heldMine.push(s.seatId);
          else heldOther.add(s.seatId);
        }
      }

      setServerBookedIds(booked);
      setServerHeldIds(heldOther);
      setSelectedSeatIds(heldMine);
      setHoldExpiresAt(data.myHoldExpiresAt ?? null);
      if (data.screening?.screeningDate) setDateId(data.screening.screeningDate);
      if (data.screening?.showtime) setShowtime(data.screening.showtime);
    } catch {
      // Fallback gracefully if offline
    }
  }, []);

  useEffect(() => {
    if (!activeScreeningId) return;
    const initTimer = window.setTimeout(() => {
      void syncServerSeats(activeScreeningId);
    }, 0);
    const poll = window.setInterval(() => {
      void syncServerSeats(activeScreeningId);
    }, 8000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(poll);
    };
  }, [activeScreeningId, syncServerSeats]);

  // Camera & Lighting controls
  const [entranceComplete, setEntranceComplete] = useState(false);
  const [skipEntrance, setSkipEntrance] = useState(false);
  const cameraPreset: CameraPreset = "overview";
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [previewSeat, setPreviewSeat] = useState<EnrichedSeat | null>(null);
  const [previewTrigger, setPreviewTrigger] = useState(0);
  const [lightingMode, setLightingMode] = useState<LightingMode>("booking");
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }, []);

  // Summary / Confirmation step
  const [bookingStep, setBookingStep] = useState<
    "select" | "summary" | "confirmed"
  >("select");
  const [confirmedBooking, setConfirmedBooking] =
    useState<DemoBookingRecord | null>(null);

  // Load seats.json, camera_path.json, lights.json
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetch("/theatre/seats.json").then((r) => r.json()),
      fetch("/theatre/camera_path.json").then((r) => r.json()),
      fetch("/theatre/lights.json").then((r) => r.json()),
    ])
      .then(([seatsJson, camJson, lightsJson]) => {
        if (cancelled) return;
        const enriched = (seatsJson.seats as RawSeatRecord[]).map(enrichSeat);
        setSeats(enriched);
        setCameraSamples(camJson.samples as CameraSample[]);
        setExportedLights(lightsJson.lights as ExportedLight[]);
        setAssetsLoaded(true);
      })
      .catch(() => {
        if (!cancelled) {
          setWebglFailed(true);
          setViewMode("2d");
          setSceneReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const seatsById = useMemo(() => {
    const map = new Map<string, EnrichedSeat>();
    for (const s of seats) map.set(s.id, s);
    return map;
  }, [seats]);

  const slotKey = useMemo(
    () => getScreeningSlotKey(selectedMovie.id, dateId, showtime),
    [selectedMovie.id, dateId, showtime]
  );

  // Combine server authoritative booked/held sets (or deterministic fallback)
  const bookedSeatIds = useMemo(() => {
    if (serverBookedIds) return serverBookedIds;
    const set = getBaselineBookedSeatIds(selectedMovie.id, dateId, showtime);
    for (const b of savedBookings) {
      if (
        b.movieId === selectedMovie.id &&
        b.dateId === dateId &&
        b.showtime === showtime
      ) {
        b.seatIds.forEach((id) => set.add(id));
      }
    }
    return set;
  }, [serverBookedIds, selectedMovie.id, dateId, showtime, savedBookings]);

  const heldSeatIds = useMemo(() => {
    if (serverHeldIds) return serverHeldIds;
    const holds = loadActiveHolds(slotKey);
    selectedSeatIds.forEach((id) => holds.delete(id));
    return holds;
  }, [serverHeldIds, slotKey, selectedSeatIds]);

  const bookingSummary = useMemo(
    () => validateAndComputeBookingTotal(selectedSeatIds, seatsById, bookedSeatIds),
    [selectedSeatIds, seatsById, bookedSeatIds]
  );

  const activeInspectedSeat = useMemo(() => {
    const id = hoveredSeatId ?? inspectedSeatId;
    return id ? seatsById.get(id) ?? null : null;
  }, [hoveredSeatId, inspectedSeatId, seatsById]);

  const handleToggleSeat = useCallback(
    async (seatId: string) => {
      const seat = seatsById.get(seatId);
      if (!seat) return;
      setInspectedSeatId(seatId);

      if (bookedSeatIds.has(seatId) || heldSeatIds.has(seatId)) {
        setStatusMessage(`${seat.displayCode} is unavailable for this showtime.`);
        return;
      }

      const isCurrentlySelected = selectedSeatIds.includes(seatId);
      setStatusMessage(null);

      if (activeScreeningId) {
        try {
          const endpoint = isCurrentlySelected ? "/api/holds/release" : "/api/holds";
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              screeningId: activeScreeningId,
              seatIds: [seatId],
            }),
          });
          const data = await res.json();
          if (!res.ok) {
            setStatusMessage(data.error || `${seat.displayCode} is unavailable.`);
            await syncServerSeats(activeScreeningId);
            return;
          }
          if (!isCurrentlySelected && data.expiresAt) {
            setHoldExpiresAt(data.expiresAt);
          }
        } catch {
          // Allow optimistic fallback if server unavailable
        }
      }

      setSelectedSeatIds((prev) =>
        isCurrentlySelected ? prev.filter((id) => id !== seatId) : [...prev, seatId]
      );
    },
    [seatsById, bookedSeatIds, heldSeatIds, selectedSeatIds, activeScreeningId, syncServerSeats]
  );

  const handleHoverSeat = useCallback(
    (seatId: string | null, clientPos?: { x: number; y: number }) => {
      setHoveredSeatId(seatId);
      setHoverPos(seatId && clientPos ? clientPos : null);
    },
    []
  );

  const handlePreviewSeatView = useCallback((seat: EnrichedSeat) => {
    setViewMode("3d");
    setSkipEntrance(true);
    setEntranceComplete(true);
    setLightingMode("preview");
    setPreviewSeat(seat);
    setPreviewTrigger((t) => t + 1);
  }, []);

  const handleReturnToSeats = useCallback(() => {
    setLightingMode("booking");
    setPreviewSeat(null);
    setPresetTrigger((t) => t + 1);
  }, []);

  const handleContinueBooking = () => {
    const check = validateAndComputeBookingTotal(
      selectedSeatIds,
      seatsById,
      bookedSeatIds
    );
    if (!check.valid) {
      setStatusMessage("Please select at least one available seat.");
      return;
    }
    if (activeScreeningId) {
      const params = new URLSearchParams({
        screeningId: activeScreeningId,
        seats: selectedSeatIds.join(","),
        guests: String(Math.max(selectedSeatIds.length, guestsParam || 1)),
      });
      router.push(`/checkout?${params.toString()}`);
      return;
    }
    saveActiveHolds(slotKey, selectedSeatIds);
    setBookingStep("summary");
  };

  const handleConfirmDemoBooking = () => {
    const check = validateAndComputeBookingTotal(
      selectedSeatIds,
      seatsById,
      bookedSeatIds
    );
    if (!check.valid) {
      setStatusMessage("One or more selected seats are no longer available.");
      setBookingStep("select");
      return;
    }

    const record: DemoBookingRecord = {
      bookingRef: `CV-DEMO-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
      movieId: selectedMovie.id,
      movieTitle: selectedMovie.title,
      dateId,
      showtime,
      language,
      seatIds: check.seats.map((s) => s.id),
      seatCodes: check.seats.map((s) => s.displayCode),
      totalAmount: check.total,
      createdAt: new Date().toISOString(),
      mode: "DEMO",
    };

    saveDemoBooking(record);
    setSavedBookings(loadSavedDemoBookings());
    setConfirmedBooking(record);
    setSelectedSeatIds([]);
    setBookingStep("confirmed");
  };

  const handleSceneReady = useCallback(() => {
    setSceneReady(true);
  }, []);

  const handleEntranceComplete = useCallback(() => {
    setEntranceComplete(true);
  }, []);

  const handleWebGLError = useCallback(() => {
    setWebglFailed(true);
    setViewMode("2d");
    setSceneReady(true);
  }, []);

  const currentDateLabel = useMemo(() => {
    const preset = SCREENING_DATES.find((d) => d.id === dateId);
    if (preset) return preset.label;
    const parsed = new Date(`${dateId}T12:00:00`);
    if (Number.isNaN(parsed.getTime())) return dateId;
    return new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    }).format(parsed);
  }, [dateId]);
  const showCinematicLoader = !assetsLoaded || (!sceneReady && viewMode === "3d");

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0D090B] text-[#F7F3EE]">
      {/* Cinematic Auditorium Loading Transition (No ordinary spinner) */}
      {showCinematicLoader && (
        <div
          aria-live="polite"
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0D090B]"
        >
          <svg
            width="64"
            height="46"
            viewBox="0 0 36 26"
            fill="none"
            className="animate-pulse"
            aria-hidden="true"
          >
            <ellipse
              cx="14"
              cy="13"
              rx="10"
              ry="5.5"
              transform="rotate(-20 14 13)"
              stroke="#A62D4D"
              strokeWidth="1.4"
            />
            <ellipse
              cx="18"
              cy="13"
              rx="10.5"
              ry="5.5"
              transform="rotate(8 18 13)"
              stroke="#F7F3EE"
              strokeOpacity="0.9"
              strokeWidth="1.2"
            />
            <ellipse
              cx="22"
              cy="13"
              rx="9.5"
              ry="5"
              transform="rotate(32 22 13)"
              stroke="#C9B9BE"
              strokeOpacity="0.7"
              strokeWidth="1.1"
            />
          </svg>
          <p
            className="mt-5 text-lg tracking-[0.26em] text-[#F7F3EE] uppercase"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Entering Auditorium
          </p>
          <p className="mt-1.5 text-[11px] tracking-[0.2em] text-[#C9B9BE] uppercase">
            {selectedMovie.title} · Preparing 3D Projection
          </p>
        </div>
      )}

      {/* Dedicated Solid Cinema Black Luxury Header */}
      <header className="relative z-30 flex h-[54px] shrink-0 items-center justify-between border-b border-[#F7F3EE]/8 bg-[#0D090B] px-4 sm:h-[60px] sm:px-7">
        {/* LEFT: Brand + Vertical Divider + Movie Title & Screening Details */}
        <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
          <button
            type="button"
            onClick={() => router.push("/")}
            aria-label="Return to CineVerse home"
            className="flex shrink-0 cursor-pointer items-center gap-2.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F7F3EE]"
          >
            <svg width="30" height="22" viewBox="0 0 36 26" fill="none" aria-hidden="true">
              <ellipse cx="14" cy="13" rx="10" ry="5.5" transform="rotate(-20 14 13)" stroke="#72132F" strokeWidth="1.6" />
              <ellipse cx="18" cy="13" rx="10.5" ry="5.5" transform="rotate(8 18 13)" stroke="#F7F3EE" strokeWidth="1.35" />
              <ellipse cx="22" cy="13" rx="9.5" ry="5" transform="rotate(32 22 13)" stroke="#B5A5AB" strokeWidth="1.2" />
            </svg>
            <span
              className="hidden text-base font-semibold tracking-[0.16em] text-[#F7F3EE] uppercase sm:inline"
              style={{ fontFamily: "var(--font-display)" }}
            >
              CINEVERSE
            </span>
          </button>

          <span className="hidden h-6 w-px shrink-0 bg-[#F7F3EE]/12 sm:inline-block" aria-hidden="true" />

          <div className="min-w-0">
            <h1
              className="truncate text-lg leading-tight font-semibold tracking-[0.02em] text-[#F7F3EE] sm:text-xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {selectedMovie.title}
            </h1>
            <p className="truncate text-[10px] leading-tight text-[#B5A5AB] sm:text-[11px]">
              {currentDateLabel} · {showtime} · {theatre}
              <span className="hidden text-[#B5A5AB]/75 md:inline"> · Demo screening</span>
            </p>
          </div>
        </div>

        {/* RIGHT: Minimal Seat Map Toggle + Circular Close Icon */}
        <div className="flex shrink-0 items-center gap-4 sm:gap-6">
          {!entranceComplete && viewMode === "3d" && !showCinematicLoader && (
            <button
              type="button"
              onClick={() => setSkipEntrance(true)}
              className="hidden cursor-pointer text-xs font-medium text-[#B5A5AB] transition-colors hover:text-[#F7F3EE] focus:outline-none sm:inline"
            >
              Skip tour
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#F7F3EE] transition-colors hover:text-[#C87890] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F7F3EE]"
          >
            {isFullscreen ? (
              <Minimize2 size={15} strokeWidth={1.6} aria-hidden="true" />
            ) : (
              <Maximize2 size={15} strokeWidth={1.6} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? "Exit" : "Fullscreen"}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setViewMode((v) => (v === "3d" && !webglFailed ? "2d" : "3d"))
            }
            aria-label={viewMode === "3d" ? "Switch to 2D seat map" : "Switch to 3D auditorium"}
            className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#F7F3EE] transition-colors hover:text-[#C87890] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F7F3EE]"
          >
            <LayoutGrid size={16} strokeWidth={1.6} aria-hidden="true" />
            <span>{viewMode === "3d" ? "Seat map" : "3D view"}</span>
          </button>

          <button
            type="button"
            onClick={() => router.push("/")}
            aria-label="Exit theatre"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#F7F3EE]/18 text-[#F7F3EE] transition-colors hover:border-[#72132F] hover:bg-[#72132F] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F7F3EE]"
          >
            <X size={15} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Dedicated 3D Theatre & Controls Workspace */}
      <main className="relative flex-1 overflow-hidden">
        {/* Main 3D Auditorium (kept mounted to preserve WebGL & HLS) + Synchronized 2D Seat Map */}
        {assetsLoaded && !webglFailed && (
          <div className={viewMode === "3d" ? "h-full w-full" : "hidden"}>
            <WebGLErrorBoundary onError={handleWebGLError}>
              <Suspense fallback={null}>
                <AuditoriumScene
                  movieId={selectedMovie.id}
                  hlsStreamSrc={selectedMovie.hlsStreamSrc}
                  seatsById={seatsById}
                  selectedSeatIds={selectedSeatIds}
                  bookedSeatIds={bookedSeatIds}
                  heldSeatIds={heldSeatIds}
                  hoveredSeatId={hoveredSeatId}
                  cameraPreset={cameraPreset}
                  presetTrigger={presetTrigger}
                  previewSeat={previewSeat}
                  previewTrigger={previewTrigger}
                  lightingMode={lightingMode}
                  isMuted={isAudioMuted}
                  skipEntrance={skipEntrance}
                  reducedMotion={reducedMotion}
                  onMuteStateChange={setIsAudioMuted}
                  onHoverSeat={handleHoverSeat}
                  onSelectSeat={handleToggleSeat}
                  onEntranceComplete={handleEntranceComplete}
                  onSceneReady={handleSceneReady}
                  onWebGLError={handleWebGLError}
                  cameraSamples={cameraSamples}
                  exportedLights={exportedLights}
                />
              </Suspense>
            </WebGLErrorBoundary>
          </div>
        )}

        {assetsLoaded && (viewMode === "2d" || webglFailed) && (
          <AccessibleSeatMap
            seats={seats}
            selectedSeatIds={selectedSeatIds}
            bookedSeatIds={bookedSeatIds}
            heldSeatIds={heldSeatIds}
            onSelectSeat={handleToggleSeat}
            onFocusSeat={setInspectedSeatId}
          />
        )}

        {/* Floating Return to Seats button only during Seat Preview Mode */}
        {viewMode === "3d" && lightingMode === "preview" && (
          <div className="absolute top-4 left-4 z-20 sm:top-5 sm:left-8">
            <button
              type="button"
              onClick={handleReturnToSeats}
              className="cursor-pointer rounded-full bg-[#F5F1EB] px-4 py-2 text-[11px] font-semibold tracking-[0.12em] text-[#0B090A] uppercase shadow-lg transition-colors hover:bg-[#C6A36B]"
            >
              Return to Seats
            </button>
          </div>
        )}

      {/* Compact Contextual Hover Tooltip */}
      {hoveredSeatId && hoverPos && seatsById.get(hoveredSeatId) && viewMode === "3d" && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-40 rounded-md border border-[#350B1B] bg-[#0D090B]/92 px-3 py-2 shadow-lg backdrop-blur-md"
          style={{
            left: Math.min(hoverPos.x + 14, typeof window !== "undefined" ? window.innerWidth - 210 : hoverPos.x + 14),
            top: Math.max(76, hoverPos.y - 54),
          }}
        >
          {(() => {
            const s = seatsById.get(hoveredSeatId)!;
            const isBooked = bookedSeatIds.has(s.id);
            const isHeld = heldSeatIds.has(s.id);
            const isSelected = selectedSeatIds.includes(s.id);
            return (
              <div className="flex items-center gap-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#F7F3EE]">
                    {s.displayCode}
                  </p>
                  <p className="text-[10px] text-[#C9B9BE]">{s.categoryLabel}</p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-xs font-semibold text-[#F7F3EE]">
                    ₹{s.price}
                  </p>
                  <p
                    className={`text-[9px] font-semibold tracking-[0.1em] uppercase ${
                      isBooked
                        ? "text-[#C9B9BE]/60"
                        : isHeld
                          ? "text-[#C9B9BE]"
                          : isSelected
                            ? "text-[#F7F3EE]"
                            : "text-[#E295AD]"
                    }`}
                  >
                    {isBooked ? "Booked" : isHeld ? "Held" : isSelected ? "Selected" : "Available"}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* Contextual Seat & Booking Card (Modern luxury floating panel) */}
      {(activeInspectedSeat || bookingSummary.seats.length > 0) && bookingStep === "select" && (
        <aside
          aria-label="Seat Information and Booking"
          className="fixed right-4 bottom-5 z-20 w-[336px] rounded-2xl border border-[#F7F3EE]/12 bg-[#0D090B]/92 p-4 shadow-2xl backdrop-blur-xl sm:right-8 sm:p-5"
        >
          {activeInspectedSeat && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-block rounded-full bg-[#6F1230]/35 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] text-[#C6A36B] uppercase">
                    {activeInspectedSeat.categoryLabel}
                  </span>
                  <h2
                    className="mt-1.5 text-2xl leading-none font-semibold tracking-[0.02em] text-[#F7F3EE]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Seat {activeInspectedSeat.displayCode}
                  </h2>
                  <p className="mt-1 text-[11px] text-[#B5A5AB]">
                    Row {activeInspectedSeat.row} ·{" "}
                    {activeInspectedSeat.deck === "balcony" ? "Balcony" : "Main Floor"}
                    {activeInspectedSeat.sofaPairLabel
                      ? ` · ${activeInspectedSeat.sofaPairLabel}`
                      : ""}
                  </p>
                </div>
                <span className="font-mono text-xl font-semibold text-[#F7F3EE]">
                  ₹{activeInspectedSeat.price}
                </span>
              </div>

              <div className="mt-3.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePreviewSeatView(activeInspectedSeat)}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#F7F3EE]/18 bg-[#171114] px-3 py-2.5 text-[11px] font-semibold text-[#F7F3EE] transition-all hover:border-[#C6A36B]/60 hover:bg-[#C6A36B] hover:text-[#0B090A]"
                >
                  <Eye size={13} strokeWidth={1.8} aria-hidden="true" />
                  <span>Preview View</span>
                </button>
                <button
                  type="button"
                  disabled={
                    bookedSeatIds.has(activeInspectedSeat.id) ||
                    heldSeatIds.has(activeInspectedSeat.id)
                  }
                  onClick={() => handleToggleSeat(activeInspectedSeat.id)}
                  className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#72132F] px-3 py-2.5 text-[11px] font-semibold text-[#F7F3EE] transition-all hover:bg-[#8E1F42] disabled:cursor-not-allowed disabled:bg-[#241419] disabled:text-[#C9B9BE]/50"
                >
                  {bookedSeatIds.has(activeInspectedSeat.id) ? (
                    <span>Booked</span>
                  ) : selectedSeatIds.includes(activeInspectedSeat.id) ? (
                    <>
                      <Minus size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Remove</span>
                    </>
                  ) : (
                    <>
                      <Check size={13} strokeWidth={2} aria-hidden="true" />
                      <span>Select Seat</span>
                    </>
                  )}
                </button>
              </div>
            </>
          )}

          {/* Modern 5-Day Calendar Strip + Full Date Picker + Showtime & Theatre */}
          <div className="mt-4 space-y-3 border-t border-[#F7F3EE]/10 pt-3.5">
            <div className="flex items-center gap-1.5">
              <div className="grid flex-1 grid-cols-5 gap-1">
                {calendarDays.map((day) => {
                  const isActive = dateId === day.iso;
                  return (
                    <button
                      key={day.iso}
                      type="button"
                      onClick={() => {
                        setDateId(day.iso);
                        setSelectedSeatIds([]);
                        setStatusMessage(null);
                      }}
                      className={`flex cursor-pointer flex-col items-center rounded-xl py-1.5 transition-all ${
                        isActive
                          ? "bg-[#72132F] text-[#F7F3EE] shadow-sm"
                          : "bg-[#171114] text-[#B5A5AB] hover:bg-[#22191D] hover:text-[#F7F3EE]"
                      }`}
                    >
                      <span className="text-[9px] font-medium uppercase opacity-80">
                        {day.dayShort}
                      </span>
                      <span className="font-mono text-xs font-semibold">
                        {day.dateNum}
                      </span>
                    </button>
                  );
                })}
              </div>

              <label
                className="relative flex h-11 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#F7F3EE]/14 bg-[#171114] text-[#C6A36B] transition-colors hover:border-[#C6A36B]/50 hover:text-[#F7F3EE]"
                title="Pick another date"
              >
                <Calendar size={14} strokeWidth={1.75} aria-hidden="true" />
                <input
                  id="seat-card-date"
                  type="date"
                  min={todayIso}
                  value={dateId}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setDateId(e.target.value);
                    setSelectedSeatIds([]);
                    setStatusMessage(null);
                  }}
                  aria-label="Pick calendar date"
                  className="absolute inset-0 cursor-pointer opacity-0 [color-scheme:dark]"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {SCREENING_TIMES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setShowtime(t);
                      setSelectedSeatIds([]);
                      setStatusMessage(null);
                    }}
                    className={`cursor-pointer rounded-lg px-2.5 py-1.5 font-mono text-[10px] font-semibold transition-all ${
                      showtime === t
                        ? "bg-[#34101B] text-[#C87890] ring-1 ring-[#72132F]"
                        : "bg-[#171114] text-[#B5A5AB] hover:text-[#F7F3EE]"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <div className="relative flex min-w-0 flex-1 items-center">
                <MapPin
                  size={11}
                  className="pointer-events-none absolute left-2 text-[#C6A36B]"
                  aria-hidden="true"
                />
                <select
                  aria-label="Select theatre"
                  value={theatre}
                  onChange={(e) => setTheatre(e.target.value)}
                  className="w-full cursor-pointer truncate rounded-lg border border-[#F7F3EE]/14 bg-[#171114] py-1.5 pr-2 pl-6 text-[10px] font-medium text-[#F7F3EE] focus:border-[#C6A36B] focus:outline-none"
                >
                  {THEATRE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Integrated Selected Seats, Total & Continue Booking / Pay Action */}
          {bookingSummary.seats.length > 0 && (
            <div className="mt-3.5 border-t border-[#F7F3EE]/10 pt-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] tracking-[0.12em] text-[#B5A5AB] uppercase">
                    Selected ({bookingSummary.seats.length})
                    {holdExpiresAt &&
                      (() => {
                        const rem = Math.max(
                          0,
                          Math.floor((new Date(holdExpiresAt).getTime() - nowMs) / 1000)
                        );
                        if (rem <= 0) return null;
                        const mm = String(Math.floor(rem / 60)).padStart(2, "0");
                        const ss = String(rem % 60).padStart(2, "0");
                        return (
                          <span className="ml-2 font-mono text-[#C87890]">
                            · Hold {mm}:{ss}
                          </span>
                        );
                      })()}
                  </p>
                  <p className="truncate font-mono text-xs text-[#F7F3EE]">
                    {bookingSummary.seats.map((s) => s.displayCode).join(", ")}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[10px] tracking-[0.12em] text-[#B5A5AB] uppercase">
                    Total (Demo)
                  </p>
                  <p className="font-mono text-lg font-semibold text-[#F7F3EE]">
                    ₹{bookingSummary.total}
                  </p>
                </div>
              </div>

              {statusMessage && (
                <p role="status" className="mt-1.5 text-[11px] text-[#C87890]">
                  {statusMessage}
                </p>
              )}

              <button
                type="button"
                disabled={!bookingSummary.valid}
                onClick={handleContinueBooking}
                className="mt-3 w-full cursor-pointer rounded-xl bg-gradient-to-r from-[#72132F] to-[#8E1F42] px-4 py-3 text-xs font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase shadow-lg transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:bg-[#241419] disabled:text-[#C9B9BE]/40"
              >
                Continue Booking · ₹{bookingSummary.total}
              </button>
            </div>
          )}
        </aside>
      )}

      {/* Booking Summary & Demo Confirmation Modal */}
      {bookingStep !== "select" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Demo Booking Summary"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D090B]/88 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-lg rounded-lg border border-[#350B1B] bg-[#0D090B] p-6 sm:p-8">
            {bookingStep === "summary" ? (
              <>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#E295AD] uppercase">
                  Demo Booking Summary · 5-Min Seat Hold Active
                </p>
                <h2
                  className="mt-1 text-2xl font-semibold text-[#F7F3EE] uppercase"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {selectedMovie.title}
                </h2>
                <p className="mt-1 text-xs text-[#C9B9BE]">
                  {currentDateLabel} · {showtime} · {theatre} · {language}
                </p>

                <div className="my-5 space-y-2 border-y border-[#350B1B] py-4">
                  {bookingSummary.seats.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="text-[#F7F3EE]">
                        <span className="font-mono font-semibold">{s.displayCode}</span>{" "}
                        · {s.categoryLabel}
                        {s.sofaPairLabel ? ` (${s.sofaPairLabel})` : ""}
                      </span>
                      <span className="font-mono text-[#C9B9BE]">₹{s.price}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between pt-2 text-sm font-semibold text-[#F7F3EE]">
                    <span>Demo Total</span>
                    <span className="font-mono">₹{bookingSummary.total}</span>
                  </div>
                </div>

                <p className="text-[11px] leading-relaxed text-[#C9B9BE]">
                  Demo reservations are stored locally in your browser to test the
                  booking journey. No real tickets or payment charges are processed.
                </p>

                <div className="mt-6 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setBookingStep("select")}
                    className="cursor-pointer rounded border border-[#F7F3EE]/25 px-4 py-2 text-xs font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase hover:bg-[#F7F3EE]/10"
                  >
                    Back to Seats
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDemoBooking}
                    className="cursor-pointer rounded bg-[#72132F] px-5 py-2 text-xs font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase hover:bg-[#8C193B]"
                  >
                    Confirm Demo Booking
                  </button>
                </div>
              </>
            ) : (
              confirmedBooking && (
                <>
                  <p className="text-[10px] font-semibold tracking-[0.2em] text-[#E295AD] uppercase">
                    Demo Reservation Confirmed
                  </p>
                  <h2
                    className="mt-1 text-3xl font-semibold text-[#F7F3EE] uppercase"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {confirmedBooking.movieTitle}
                  </h2>
                  <p className="mt-1 font-mono text-xs text-[#C9B9BE]">
                    Ref: {confirmedBooking.bookingRef} ·{" "}
                    {SCREENING_DATES.find((d) => d.id === confirmedBooking.dateId)
                      ?.label ?? confirmedBooking.dateId}{" "}
                    · {confirmedBooking.showtime} · {confirmedBooking.language}
                  </p>

                  <div className="my-5 rounded bg-[#160D12] p-4">
                    <p className="text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                      Reserved Demo Seats
                    </p>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#F7F3EE]">
                      {confirmedBooking.seatCodes.join(", ")}
                    </p>
                    <p className="mt-2 font-mono text-xs text-[#E295AD]">
                      Demo Total: ₹{confirmedBooking.totalAmount} (Saved locally)
                    </p>
                  </div>

                  <div className="mt-6 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setBookingStep("select")}
                      className="cursor-pointer rounded border border-[#F7F3EE]/25 px-4 py-2 text-xs font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase hover:bg-[#F7F3EE]/10"
                    >
                      Book More Seats
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push("/")}
                      className="cursor-pointer rounded bg-[#72132F] px-5 py-2 text-xs font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase hover:bg-[#8C193B]"
                    >
                      Return Home
                    </button>
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}
      </main>
    </div>
  );
}

export default function BookPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0D090B]" />}>
      <BookExperienceInner />
    </Suspense>
  );
}
