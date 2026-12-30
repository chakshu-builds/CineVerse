import type { AuditoriumType, CinemaAuditoriumInfo } from "./types";

export const GRAND_PRICING_PAISE: Record<string, number> = {
  CLASSIC: 29900,
  PRIME: 44900,
  ROYAL_RECLINER: 79900,
};

export const IMAX_PRICING_PAISE: Record<string, number> = {
  CLASSIC: 29000,
  PRIME: 44000,
  VIP_LOUNGE: 69000,
};

export const AUDITORIUM_CATALOG: Record<string, CinemaAuditoriumInfo> = {
  "cineverse-grand": {
    id: "cineverse-grand",
    slug: "grand",
    name: "Infinity Vision",
    chain: "Lower Parel",
    experience: "3D Luxury Stadium · Dolby Atmos",
    city: "Mumbai",
    totalSeats: 250,
    formats: ["2D", "Dolby Atmos", "Infinity Vision"],
    pricingPaise: GRAND_PRICING_PAISE,
  },
  "cineverse-imax-demo": {
    id: "cineverse-imax-demo",
    slug: "imax",
    name: "CineVerse IMAX",
    chain: "Worli Seaface",
    experience: "IMAX with Laser · 4K Dual",
    city: "Mumbai",
    totalSeats: 448,
    formats: ["IMAX / Laser"],
    pricingPaise: IMAX_PRICING_PAISE,
  },
  "cineverse-screenx": {
    id: "cineverse-screenx",
    slug: "screenx",
    name: "CineVerse ScreenX",
    chain: "Bandra West",
    experience: "270° Multi-Projection · Dolby Atmos",
    city: "Mumbai",
    totalSeats: 379,
    formats: ["ScreenX 270°"],
    pricingPaise: IMAX_PRICING_PAISE,
  },
};

export function getAuditoriumInfo(idOrSlug?: string | null): CinemaAuditoriumInfo {
  if (!idOrSlug) return AUDITORIUM_CATALOG["cineverse-grand"];
  const key = idOrSlug.toLowerCase();
  if (key in AUDITORIUM_CATALOG) return AUDITORIUM_CATALOG[key];
  const bySlug = Object.values(AUDITORIUM_CATALOG).find(
    (a) => a.slug === key || a.name.toLowerCase() === key
  );
  return bySlug ?? AUDITORIUM_CATALOG["cineverse-grand"];
}

export function getAllAuditoriums(): CinemaAuditoriumInfo[] {
  return Object.values(AUDITORIUM_CATALOG);
}

export function resolveAuditoriumType(idOrName?: string | null): AuditoriumType {
  if (!idOrName) return "grand";
  const lower = idOrName.toLowerCase();
  if (lower.includes("imax")) return "imax";
  if (lower.includes("infinity")) return "infinity";
  if (lower.includes("screenx")) return "screenx";
  return "grand";
}
