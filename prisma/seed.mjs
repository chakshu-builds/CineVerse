import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const prisma = new PrismaClient();

export const CATEGORY_PRICING_PAISE = {
  CLASSIC: 24900,
  PRIME: 39900,
  ROYAL_RECLINER: 59900,
  ROYAL_SOFA: 79900,
  VIP_LOUNGE: 99900,
  BALCONY: 49900,
};

function resolveDetailedCategory(seat) {
  if (seat.category === "CLASSIC") return "CLASSIC";
  if (seat.category === "PRIME") return "PRIME";
  if (seat.category === "BALCONY") return "BALCONY";
  if (seat.row === "R1") return "ROYAL_RECLINER";
  if (seat.row === "R2" && (seat.seat_number === 1 || seat.seat_number === 14)) {
    return "VIP_LOUNGE";
  }
  return "ROYAL_SOFA";
}

function getSofaPairLabel(seat, detailedCategory) {
  if (detailedCategory !== "ROYAL_SOFA") return null;
  const pairIndex = Math.floor((seat.seat_number - 2) / 2) + 1;
  const side = seat.seat_number % 2 === 0 ? "Left" : "Right";
  return `Sofa ${pairIndex} (${side} Occupant)`;
}

function getBaselineBookedSeatIds(movieId, dateStr, showtime) {
  const seed = `${movieId}|${dateStr}|${showtime}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  const presetPools = [
    "SEAT_PRIME_F_008",
    "SEAT_PRIME_F_009",
    "SEAT_PRIME_F_010",
    "SEAT_PRIME_G_011",
    "SEAT_PRIME_G_012",
    "SEAT_CLASSIC_C_009",
    "SEAT_CLASSIC_C_010",
    "SEAT_ROYAL_R1_007",
    "SEAT_ROYAL_R1_008",
    "SEAT_ROYAL_R2_006",
    "SEAT_BALCONY_B1_010",
    "SEAT_BALCONY_B1_011",
  ];
  const booked = new Set();
  presetPools.forEach((id, idx) => {
    if ((hash + idx * 7) % 3 !== 0) booked.add(id);
  });
  return booked;
}

const MOVIES = [
  {
    id: "doomsday",
    slug: "doomsday",
    title: "Avengers: Doomsday",
    tagline: "Every era ends in reckoning.",
    subtitle: "Marvel Studios",
    description:
      "When a powerful new threat emerges in the form of Doctor Doom, Earth's mightiest heroes must unite across realities to protect the multiverse. As worlds collide and alliances are tested, an extraordinary battle unfolds that could change the fate of existence forever.",
    genre: "Sci-Fi · Action",
    availability: "upcoming",
    backdropSrc: "/videos/doomsday-fallback.webp",
    cardSrc: "/videos/doomsday-fallback.webp",
    hlsStreamSrc: "/streams/doomsday/master.m3u8",
    languages: ["English (IMAX)", "Hindi"],
  },
  {
    id: "ramayana",
    slug: "ramayana",
    title: "Ramayana",
    tagline: "A timeless legend, forged for the grandest screen.",
    subtitle: "Directed by Nitesh Tiwari",
    description:
      "An epic tale of courage, devotion, sacrifice, and righteousness follows Lord Rama on his extraordinary journey through exile, love, and destiny. As he confronts the mighty Ravana, a legendary battle between good and evil unfolds to restore Dharma and justice.",
    genre: "Mythological · Epic",
    availability: "upcoming",
    backdropSrc: "/videos/ramayana-fallback.webp",
    cardSrc: "/videos/ramayana-fallback.webp",
    hlsStreamSrc: "/streams/ramayana/master.m3u8",
    languages: ["Hindi", "Tamil", "Telugu"],
  },
  {
    id: "king",
    slug: "king",
    title: "KING",
    tagline: "The rules belong to him.",
    subtitle: "Shah Rukh Khan · Directed by Siddharth Anand",
    description:
      "Power, ambition and an uncompromising presence. Shah Rukh Khan returns in a high-intensity cinematic experience directed by Siddharth Anand.",
    genre: "Action · Thriller",
    availability: "screening",
    backdropSrc: "/videos/king-fallback.webp",
    cardSrc: "/videos/king-card.webp",
    hlsStreamSrc: "/streams/king/master.m3u8",
    languages: ["Hindi", "English"],
  },
];

export async function runSeed(client = prisma) {
  const seatsJsonPath = path.resolve(__dirname, "../public/theatre/seats.json");
  const seatsPayload = JSON.parse(fs.readFileSync(seatsJsonPath, "utf-8"));
  const rawSeats = seatsPayload.seats;
  if (!Array.isArray(rawSeats) || rawSeats.length !== 250) {
    throw new Error(`Expected 250 seats in seats.json, found ${rawSeats?.length}`);
  }

  // 1. Upsert Movies (and deactivate any obsolete non-active entries)
  for (const m of MOVIES) {
    await client.movie.upsert({
      where: { id: m.id },
      update: { ...m, isActive: true },
      create: { ...m, isActive: true },
    });
  }

  // 2. Upsert Auditorium (250-seat CineVerse Grand Auditorium)
  const auditorium = await client.auditorium.upsert({
    where: { id: "cineverse-grand" },
    update: {
      name: "CineVerse Grand · PVR IMAX",
      chain: "PVR IMAX",
      experience: "IMAX Laser · Royal Sofa",
      totalSeats: 250,
    },
    create: {
      id: "cineverse-grand",
      slug: "cineverse-grand",
      name: "CineVerse Grand · PVR IMAX",
      chain: "PVR IMAX",
      experience: "IMAX Laser · Royal Sofa",
      totalSeats: 250,
    },
  });

  // 3. Upsert all 250 Seat records from seats.json
  for (const s of rawSeats) {
    const detailedCategory = resolveDetailedCategory(s);
    const displayCode = `${s.row}-${String(s.seat_number).padStart(2, "0")}`;
    const sofaPairLabel = getSofaPairLabel(s, detailedCategory);

    await client.seat.upsert({
      where: { id: s.id },
      update: {
        auditoriumId: auditorium.id,
        meshName: s.mesh_name,
        row: s.row,
        seatNumber: s.seat_number,
        displayCode,
        category: s.category,
        detailedCategory,
        deck: s.deck,
        sofaPairLabel,
        posX: s.position[0],
        posY: s.position[1],
        posZ: s.position[2],
        viewPositionJson: s.seat_view.position,
        viewTargetJson: s.seat_view.target,
        viewFov: s.seat_view.vertical_fov_degrees,
      },
      create: {
        id: s.id,
        auditoriumId: auditorium.id,
        meshName: s.mesh_name,
        row: s.row,
        seatNumber: s.seat_number,
        displayCode,
        category: s.category,
        detailedCategory,
        deck: s.deck,
        sofaPairLabel,
        posX: s.position[0],
        posY: s.position[1],
        posZ: s.position[2],
        viewPositionJson: s.seat_view.position,
        viewTargetJson: s.seat_view.target,
        viewFov: s.seat_view.vertical_fov_degrees,
      },
    });
  }

  // 4. Create Screenings for Today + next 3 days across showtimes & primary languages
  const today = new Date();
  const dates = Array.from({ length: 4 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  });
  const showtimes = ["14:15", "17:45", "21:15"];

  let screeningsCreated = 0;
  for (const movie of MOVIES) {
    for (const dateStr of dates) {
      for (const showtime of showtimes) {
        const language = movie.languages[0];
        const existing = await client.screening.findUnique({
          where: {
            movieId_auditoriumId_screeningDate_showtime_language: {
              movieId: movie.id,
              auditoriumId: auditorium.id,
              screeningDate: dateStr,
              showtime,
              language,
            },
          },
        });
        if (existing) continue;

        const screening = await client.screening.create({
          data: {
            movieId: movie.id,
            auditoriumId: auditorium.id,
            screeningDate: dateStr,
            showtime,
            language,
            isDemo: true,
            pricingPaiseJson: CATEGORY_PRICING_PAISE,
            status: "ACTIVE",
          },
        });

        const baselineBooked = getBaselineBookedSeatIds(movie.id, dateStr, showtime);
        const screeningSeatRows = rawSeats.map((s) => {
          const detailedCategory = resolveDetailedCategory(s);
          return {
            screeningId: screening.id,
            seatId: s.id,
            pricePaise: CATEGORY_PRICING_PAISE[detailedCategory],
            status: baselineBooked.has(s.id) ? "BOOKED" : "AVAILABLE",
          };
        });

        await client.screeningSeat.createMany({
          data: screeningSeatRows,
          skipDuplicates: true,
        });
        screeningsCreated += 1;
      }
    }
  }

  console.log(`Seeded ${MOVIES.length} movies, 250 seats, and ${screeningsCreated} new screenings.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runSeed()
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
