"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, LocateFixed, Search, X } from "lucide-react";
import {
  INDIAN_CITIES,
  findNearestIndianCity,
  searchIndianCities,
} from "@/features/location/indianCities";

const STORAGE_KEY = "cineverse:selectedCity";
const DEFAULT_CITY = "Mumbai";
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

const POPULAR_LANDMARKS = [
  { name: "Mumbai", image: "/images/cities/mumbai.webp", alt: "Gateway of India, Mumbai" },
  { name: "Delhi", matchName: "Delhi NCR", image: "/images/cities/delhi.webp", alt: "India Gate, Delhi" },
  { name: "Bengaluru", image: "/images/cities/bengaluru.webp", alt: "Vidhana Soudha, Bengaluru" },
  { name: "Hyderabad", image: "/images/cities/hyderabad.webp", alt: "Charminar, Hyderabad" },
  { name: "Chennai", image: "/images/cities/chennai.webp", alt: "Marina Beach, Chennai" },
  { name: "Kolkata", image: "/images/cities/kolkata.webp", alt: "Howrah Bridge, Kolkata" },
];

interface LocationContextValue {
  selectedCity: string;
  setSelectedCity: (city: string) => void;
  isLocationModalOpen: boolean;
  openLocationModal: () => void;
  closeLocationModal: () => void;
}

const LocationContext = createContext<LocationContextValue>({
  selectedCity: DEFAULT_CITY,
  setSelectedCity: () => {},
  isLocationModalOpen: false,
  openLocationModal: () => {},
  closeLocationModal: () => {},
});

export function useLocation() {
  return useContext(LocationContext);
}

function subscribeCity(cb: () => void): () => void {
  window.addEventListener("storage", cb);
  window.addEventListener("cineverse:city-change", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("cineverse:city-change", cb);
  };
}

function getCitySnapshot(): string {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved && saved.trim().length > 0 ? saved.trim() : DEFAULT_CITY;
  } catch {
    return DEFAULT_CITY;
  }
}

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const selectedCity = useSyncExternalStore(
    subscribeCity,
    getCitySnapshot,
    () => DEFAULT_CITY
  );
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  const setSelectedCity = useCallback((city: string) => {
    const clean = city.trim() || DEFAULT_CITY;
    try {
      window.localStorage.setItem(STORAGE_KEY, clean);
      window.dispatchEvent(new Event("cineverse:city-change"));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const openLocationModal = useCallback(() => setIsLocationModalOpen(true), []);
  const closeLocationModal = useCallback(() => setIsLocationModalOpen(false), []);

  return (
    <LocationContext.Provider
      value={{
        selectedCity,
        setSelectedCity,
        isLocationModalOpen,
        openLocationModal,
        closeLocationModal,
      }}
    >
      {children}
      <LocationModal
        open={isLocationModalOpen}
        selectedCity={selectedCity}
        onSelectCity={(city) => {
          setSelectedCity(city);
          closeLocationModal();
        }}
        onClose={closeLocationModal}
      />
    </LocationContext.Provider>
  );
}

function LocationModal({
  open,
  selectedCity,
  onSelectCity,
  onClose,
}: {
  open: boolean;
  selectedCity: string;
  onSelectCity: (city: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [activeLetter, setActiveLetter] = useState<string>("A");
  const [detecting, setDetecting] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleClose = useCallback(() => {
    setQuery("");
    setGeoError(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, handleClose]);

  const filteredCities = useMemo(() => {
    const trimmed = query.trim();
    if (trimmed) {
      return searchIndianCities(trimmed).sort((a, b) =>
        a.name.localeCompare(b.name)
      );
    }
    return INDIAN_CITIES.filter((c) =>
      c.name.toUpperCase().startsWith(activeLetter)
    ).sort((a, b) => a.name.localeCompare(b.name));
  }, [query, activeLetter]);

  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setGeoError(
        "Geolocation is not supported by your browser. Please select your city manually."
      );
      return;
    }
    setDetecting(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nearest = findNearestIndianCity(
          pos.coords.latitude,
          pos.coords.longitude
        );
        setDetecting(false);
        onSelectCity(nearest.name);
      },
      (err) => {
        setDetecting(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            "Location permission was denied. Please search and select your city below."
          );
        } else {
          setGeoError(
            "Unable to detect your location right now. Please select your city manually."
          );
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 px-3 py-3 backdrop-blur-sm sm:px-4 sm:py-6 sm:backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Choose your city"
            className="relative flex max-h-[calc(100dvh-1.5rem)] w-full sm:max-h-[85dvh] sm:w-[88vw] max-w-[1160px] flex-col overflow-hidden rounded-[24px] border border-[#C6A36B]/40 bg-[radial-gradient(ellipse_at_top_left,rgba(101,14,36,0.42),rgba(10,10,12,0.97)_58%)] text-[#F4EEE4] shadow-[0_28px_90px_rgba(0,0,0,0.88)] backdrop-blur-xl"
          >
            {/* Top-right close icon */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close city selector"
              className="absolute top-5 right-5 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-[#F4EEE4]/75 transition-colors hover:bg-white/10 hover:text-[#F4EEE4] sm:top-6 sm:right-6"
            >
              <X className="h-5 w-5" strokeWidth={1.5} />
            </button>

            {/* Header + Search */}
            <div className="px-6 pt-6 pb-4 sm:px-9 sm:pt-7">
              <h2 className="font-display text-[32px] leading-none font-normal tracking-[0.01em] text-[#F4EEE4] sm:text-[38px]">
                Choose your city
              </h2>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-[#A39C94]"
                    strokeWidth={1.75}
                  />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search for a city"
                    aria-label="Search for a city"
                    className="h-11 w-full rounded-[8px] border border-[#F4EEE4]/20 bg-[#080808]/60 pr-4 pl-11 font-sans text-base sm:text-sm text-[#F4EEE4] placeholder-[#A39C94] outline-none transition-colors focus:border-[#C6A36B]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleDetectLocation}
                  disabled={detecting}
                  className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[8px] bg-[#650E24] px-5 font-sans text-[13.5px] font-medium text-[#F4EEE4] transition-colors hover:bg-[#7A132D] disabled:opacity-60"
                >
                  <LocateFixed className="h-4 w-4" strokeWidth={1.75} />
                  <span>{detecting ? "Detecting..." : "Detect my location"}</span>
                </button>
              </div>

              {geoError && (
                <p className="mt-2.5 font-sans text-[12px] text-[#E5A93C]">
                  {geoError}
                </p>
              )}
            </div>

            {/* Popular Cities */}
            {!query.trim() && (
              <div className="px-6 pt-2 pb-6 sm:px-9">
                <p className="mb-3.5 font-sans text-[16px] font-semibold text-[#F4EEE4] sm:text-[17px]">
                  Popular cities
                </p>
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
                  {POPULAR_LANDMARKS.map((city, idx) => {
                    const targetName = city.matchName ?? city.name;
                    const isSelected =
                      selectedCity.toLowerCase() === targetName.toLowerCase() ||
                      selectedCity.toLowerCase() === city.name.toLowerCase();
                    return (
                      <motion.button
                        key={city.name}
                        type="button"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: idx * 0.04,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        onClick={() => onSelectCity(targetName)}
                        className={`group relative h-[132px] w-full cursor-pointer overflow-hidden rounded-[12px] border text-left transition-all duration-200 sm:h-[144px] lg:h-[152px] ${
                          isSelected
                            ? "border-[#E3C07B] ring-1 ring-[#E3C07B]"
                            : "border-white/15 hover:border-[#C6A36B]/70"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={city.image}
                          alt={city.alt}
                          className="h-full w-full object-cover brightness-95 contrast-105 saturate-110 transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                        {isSelected && (
                          <span className="absolute top-2 right-2 inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#E3C07B] text-[#080808] shadow-sm">
                            <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                          </span>
                        )}
                        <span className="absolute bottom-2.5 left-3 font-sans text-[14px] font-medium text-[#F4EEE4]">
                          {city.name}
                        </span>
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* All Cities + A-Z Filter */}
            <div className="flex min-h-0 flex-1 flex-col px-6 pb-7 sm:px-9">
              <div className="flex items-center gap-4">
                <p className="shrink-0 font-sans text-[16px] font-semibold text-[#F4EEE4] sm:text-[17px]">
                  {query.trim()
                    ? `Matching cities (${filteredCities.length})`
                    : "All cities"}
                </p>
                <div className="h-px flex-1 bg-white/15" />
              </div>

              {!query.trim() && (
                <div className="mt-3.5 flex w-full items-center justify-between gap-1 overflow-x-auto border-b border-white/10 pb-2.5">
                  {ALPHABET.map((letter) => {
                    const active = activeLetter === letter;
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => setActiveLetter(letter)}
                        className={`relative cursor-pointer pb-1 font-sans text-[12px] font-medium transition-colors ${
                          active
                            ? "text-[#E3C07B]"
                            : "text-[#A39C94] hover:text-[#F4EEE4]"
                        }`}
                      >
                        {letter}
                        {active && (
                          <span className="absolute inset-x-0 -bottom-[11px] h-[2px] rounded-full bg-[#E3C07B]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 flex-1 overflow-y-auto pr-2 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#C6A36B]/35 [&::-webkit-scrollbar-track]:bg-transparent">
                {filteredCities.length === 0 ? (
                  <p className="py-8 text-center font-sans text-[13.5px] text-[#A39C94]">
                    No cities found{query.trim() ? ` matching "${query}"` : ` starting with "${activeLetter}"`}.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {filteredCities.map((city) => {
                      const active =
                        selectedCity.toLowerCase() === city.name.toLowerCase();
                      return (
                        <button
                          key={`${city.name}-${city.state}`}
                          type="button"
                          onClick={() => onSelectCity(city.name)}
                          className={`flex cursor-pointer items-center justify-between rounded-[6px] px-2 py-1.5 text-left font-sans text-[14px] transition-colors ${
                            active
                              ? "bg-[#650E24]/70 font-medium text-[#E3C07B]"
                              : "text-[#F4EEE4]/90 hover:bg-white/5 hover:text-[#E3C07B]"
                          }`}
                        >
                          <span className="truncate">{city.name}</span>
                          {active && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[#E3C07B]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
