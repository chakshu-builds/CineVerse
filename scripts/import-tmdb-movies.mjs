import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(ROOT, ".env.local");
const CATALOGUE_PATH = path.join(ROOT, "src", "features", "movies", "catalogue.json");
const MOVIES_PUBLIC_DIR = path.join(ROOT, "public", "movies");
const CAST_PUBLIC_DIR = path.join(MOVIES_PUBLIC_DIR, "cast");

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG_BASE = "https://image.tmdb.org/t/p";
const CONCURRENCY = 4;

// Curated target catalogue (~60 unique titles).
// localId maps explicitly to existing CineVerse booking/hero IDs without implying bookability.
const MOVIE_TARGETS = [
  // --- Featured / Existing Local IDs ---
  { title: "Avengers: Doomsday", year: 2026, category: "upcoming", localId: "doomsday", slug: "avengers-doomsday", bookable: false },
  { title: "Ramayana", year: 2026, category: "upcoming", localId: "ramayana", slug: "ramayana", bookable: false },
  { title: "King", year: 2026, category: "upcoming", localId: "king", slug: "king", bookable: true, originalLanguage: "hi" },

  // --- Hollywood (20) ---
  { title: "Interstellar", year: 2014, category: "hollywood" },
  { title: "Dune: Part Two", year: 2024, category: "hollywood" },
  { title: "Dune", year: 2021, category: "hollywood" },
  { title: "Oppenheimer", year: 2023, category: "hollywood" },
  { title: "The Batman", year: 2022, category: "hollywood" },
  { title: "Inception", year: 2010, category: "hollywood" },
  { title: "Blade Runner 2049", year: 2017, category: "hollywood" },
  { title: "The Dark Knight", year: 2008, category: "hollywood" },
  { title: "Mad Max: Fury Road", year: 2015, category: "hollywood" },
  { title: "John Wick: Chapter 4", year: 2023, category: "hollywood" },
  { title: "Top Gun: Maverick", year: 2022, category: "hollywood" },
  { title: "Avatar", year: 2009, category: "hollywood" },
  { title: "Avatar: The Way of Water", year: 2022, category: "hollywood" },
  { title: "Arrival", year: 2016, category: "hollywood" },
  { title: "Dunkirk", year: 2017, category: "hollywood" },
  { title: "Tenet", year: 2020, category: "hollywood" },
  { title: "Gladiator", year: 2000, category: "hollywood" },
  { title: "Gladiator II", year: 2024, category: "hollywood" },
  { title: "Joker", year: 2019, category: "hollywood" },
  { title: "Spider-Man: Across the Spider-Verse", year: 2023, category: "hollywood" },

  // --- Bollywood (20) ---
  { title: "Jawan", year: 2023, category: "bollywood", originalLanguage: "hi" },
  { title: "Pathaan", year: 2023, category: "bollywood", originalLanguage: "hi" },
  { title: "Animal", year: 2023, category: "bollywood", originalLanguage: "hi" },
  { title: "12th Fail", year: 2023, category: "bollywood", originalLanguage: "hi" },
  { title: "Stree 2", year: 2024, category: "bollywood", originalLanguage: "hi" },
  { title: "Dunki", year: 2023, category: "bollywood", originalLanguage: "hi" },
  { title: "Fighter", year: 2024, category: "bollywood", originalLanguage: "hi" },
  { title: "Andhadhun", year: 2018, category: "bollywood", originalLanguage: "hi" },
  { title: "3 Idiots", year: 2009, category: "bollywood", originalLanguage: "hi" },
  { title: "Dangal", year: 2016, category: "bollywood", originalLanguage: "hi" },
  { title: "Zindagi Na Milegi Dobara", year: 2011, category: "bollywood", originalLanguage: "hi" },
  { title: "Bajirao Mastani", year: 2015, category: "bollywood", originalLanguage: "hi" },
  { title: "Lagaan", year: 2001, category: "bollywood", originalLanguage: "hi" },
  { title: "Tumbbad", year: 2018, category: "bollywood", originalLanguage: "hi" },
  { title: "Drishyam 2", year: 2022, category: "bollywood", originalLanguage: "hi" },
  { title: "Chhaava", year: 2025, category: "bollywood", originalLanguage: "hi" },
  { title: "Swades", year: 2004, category: "bollywood", originalLanguage: "hi" },
  { title: "Gangs of Wasseypur", year: 2012, category: "bollywood", originalLanguage: "hi" },
  { title: "Barfi!", year: 2012, category: "bollywood", originalLanguage: "hi" },
  { title: "Yeh Jawaani Hai Deewani", year: 2013, category: "bollywood", originalLanguage: "hi" },

  // --- South Indian (10) ---
  { title: "RRR", year: 2022, category: "south-indian", originalLanguage: "te" },
  { title: "Baahubali 2: The Conclusion", year: 2017, category: "south-indian", originalLanguage: "te" },
  { title: "K.G.F: Chapter 2", year: 2022, category: "south-indian", originalLanguage: "kn" },
  { title: "Kalki 2898 AD", year: 2024, category: "south-indian", originalLanguage: "te" },
  { title: "Kantara", year: 2022, category: "south-indian", originalLanguage: "kn" },
  { title: "Vikram", year: 2022, category: "south-indian", originalLanguage: "ta" },
  { title: "Jailer", year: 2023, category: "south-indian", originalLanguage: "ta" },
  { title: "Leo", year: 2023, category: "south-indian", originalLanguage: "ta" },
  { title: "Pushpa 2: The Rule", year: 2024, category: "south-indian", originalLanguage: "te" },
  { title: "Manjummel Boys", year: 2024, category: "south-indian", originalLanguage: "ml" },

  // --- Additional Upcoming (7 + 3 featured = 10 upcoming) ---
  { title: "The Batman: Part II", year: 2027, category: "upcoming" },
  { title: "Dune: Part Three", year: 2026, category: "upcoming" },
  { title: "The Odyssey", year: 2026, category: "upcoming" },
  { title: "Spider-Man: Brand New Day", year: 2026, category: "upcoming" },
  { title: "Avatar: Fire and Ash", year: 2025, category: "upcoming" },
  { title: "Mission: Impossible - The Final Reckoning", year: 2025, category: "upcoming" },
  { title: "Superman", year: 2025, category: "upcoming" },
];

function loadEnvLocalKey() {
  if (process.env.TMDB_API_KEY?.trim()) {
    return process.env.TMDB_API_KEY.trim();
  }
  if (!fs.existsSync(ENV_LOCAL_PATH)) {
    return null;
  }
  const content = fs.readFileSync(ENV_LOCAL_PATH, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    if (key !== "TMDB_API_KEY") continue;
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value.trim() || null;
  }
  return null;
}

function slugify(value) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function fetchWithRetry(url, headers = {}, retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers });
      if (res.status === 429 || res.status >= 500) {
        const waitMs = 600 * attempt;
        await new Promise((r) => setTimeout(r, waitMs));
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }
  }
  throw lastErr;
}

async function tmdbJson(endpoint, apiKey, params = {}) {
  const url = new URL(`${TMDB_BASE}${endpoint}`);
  const isBearer = apiKey.length > 60 && apiKey.includes(".");
  if (!isBearer) {
    url.searchParams.set("api_key", apiKey);
  }
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      url.searchParams.set(k, String(v));
    }
  }
  const headers = isBearer
    ? { Authorization: `Bearer ${apiKey}`, Accept: "application/json" }
    : { Accept: "application/json" };
  const res = await fetchWithRetry(url.toString(), headers);
  return res.json();
}

async function downloadFile(url, destPath) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 0) {
    return { downloaded: false, existed: true, bytes: fs.statSync(destPath).size };
  }
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const res = await fetchWithRetry(url);
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(destPath, buffer);
  return { downloaded: true, existed: false, bytes: buffer.length };
}

function pickBestImage(images, preferredLangs = ["en", null]) {
  if (!Array.isArray(images) || images.length === 0) return null;
  for (const lang of preferredLangs) {
    const matches = images.filter((img) =>
      lang === null ? !img.iso_639_1 : img.iso_639_1 === lang
    );
    if (matches.length > 0) {
      matches.sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0) || (b.width ?? 0) - (a.width ?? 0));
      return matches[0];
    }
  }
  const sorted = [...images].sort(
    (a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0) || (b.width ?? 0) - (a.width ?? 0)
  );
  return sorted[0] ?? null;
}

function extractIndiaCertification(releaseDates) {
  const results = releaseDates?.results;
  if (!Array.isArray(results)) return null;
  const india = results.find((entry) => entry.iso_3166_1 === "IN");
  if (!india || !Array.isArray(india.release_dates)) return null;
  const withCert = india.release_dates.find(
    (d) => typeof d.certification === "string" && d.certification.trim().length > 0
  );
  return withCert ? withCert.certification.trim() : null;
}

function pickBestMatch(results, target) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const targetTitle = target.title.toLowerCase().trim();
  const scored = results.map((movie) => {
    let score = 0;
    const mTitle = (movie.title || "").toLowerCase().trim();
    const mOrig = (movie.original_title || "").toLowerCase().trim();
    const mYear = movie.release_date ? Number(movie.release_date.slice(0, 4)) : null;

    if (mTitle === targetTitle || mOrig === targetTitle) score += 50;
    else if (mTitle.includes(targetTitle) || mOrig.includes(targetTitle)) score += 20;

    if (target.year && mYear === target.year) score += 35;
    else if (target.year && mYear && Math.abs(mYear - target.year) <= 1) score += 15;

    if (target.originalLanguage && movie.original_language === target.originalLanguage) {
      score += 30;
    }

    score += Math.min(15, (movie.popularity ?? 0) / 10);
    return { movie, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.score >= 25 ? scored[0].movie : scored[0]?.movie ?? null;
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function runner() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runner));
  return results;
}

function dirSizeBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += dirSizeBytes(full);
    else total += fs.statSync(full).size;
  }
  return total;
}

async function main() {
  const apiKey = loadEnvLocalKey();
  if (!apiKey) {
    console.error("TMDB_API_KEY is missing in .env.local and process environment.");
    process.exit(1);
  }

  fs.mkdirSync(MOVIES_PUBLIC_DIR, { recursive: true });
  fs.mkdirSync(CAST_PUBLIC_DIR, { recursive: true });

  const stats = {
    posters: 0,
    backdrops: 0,
    logos: 0,
    castImages: 0,
    missing: [],
  };

  const seenTmdbIds = new Set();

  const records = await runPool(MOVIE_TARGETS, CONCURRENCY, async (target) => {
    try {
      const searchData = await tmdbJson("/search/movie", apiKey, {
        query: target.title,
        include_adult: false,
        language: "en-US",
        ...(target.year ? { year: target.year } : {}),
      });

      let match = pickBestMatch(searchData.results, target);
      if (!match && target.year) {
        const fallbackSearch = await tmdbJson("/search/movie", apiKey, {
          query: target.title,
          include_adult: false,
          language: "en-US",
        });
        match = pickBestMatch(fallbackSearch.results, target);
      }

      if (!match) {
        stats.missing.push(`${target.title} (${target.year ?? "n/a"}): TMDB match not found`);
        return null;
      }

      if (seenTmdbIds.has(match.id)) {
        return null;
      }
      seenTmdbIds.add(match.id);

      const details = await tmdbJson(`/movie/${match.id}`, apiKey, {
        append_to_response: "credits,videos,images,release_dates",
        include_image_language: "en,null,hi,te,ta,kn,ml",
      });

      const slug = target.slug ?? slugify(details.title || target.title);
      const movieDir = path.join(MOVIES_PUBLIC_DIR, slug);

      // --- Poster (2:3, prefer English) ---
      const posterPick =
        pickBestImage(details.images?.posters, ["en", null]) ??
        (details.poster_path ? { file_path: details.poster_path } : null);
      let posterUrl = null;
      if (posterPick?.file_path) {
        try {
          await downloadFile(
            `${TMDB_IMG_BASE}/w780${posterPick.file_path}`,
            path.join(movieDir, "poster.jpg")
          );
          posterUrl = `/movies/${slug}/poster.jpg`;
          stats.posters++;
        } catch {
          stats.missing.push(`${slug}: poster download failed`);
        }
      } else {
        stats.missing.push(`${slug}: poster unavailable`);
      }

      // --- Backdrop (16:9, prefer text-free / null language) ---
      const backdropPick =
        pickBestImage(details.images?.backdrops, [null, "en"]) ??
        (details.backdrop_path ? { file_path: details.backdrop_path } : null);
      let backdropUrl = null;
      if (backdropPick?.file_path) {
        try {
          await downloadFile(
            `${TMDB_IMG_BASE}/w1280${backdropPick.file_path}`,
            path.join(movieDir, "backdrop.jpg")
          );
          backdropUrl = `/movies/${slug}/backdrop.jpg`;
          stats.backdrops++;
        } catch {
          stats.missing.push(`${slug}: backdrop download failed`);
        }
      } else {
        stats.missing.push(`${slug}: backdrop unavailable`);
      }

      // --- Transparent Title Logo (prefer English PNG) ---
      const pngLogos = (details.images?.logos ?? []).filter(
        (l) => typeof l.file_path === "string" && l.file_path.toLowerCase().endsWith(".png")
      );
      const logoPick = pickBestImage(pngLogos, ["en", null]);
      let logoUrl = null;
      if (logoPick?.file_path) {
        try {
          await downloadFile(
            `${TMDB_IMG_BASE}/w500${logoPick.file_path}`,
            path.join(movieDir, "logo.png")
          );
          logoUrl = `/movies/${slug}/logo.png`;
          stats.logos++;
        } catch {
          stats.missing.push(`${slug}: logo download failed`);
        }
      } else {
        stats.missing.push(`${slug}: transparent logo unavailable`);
      }

      // --- Director & Top Cast (deduplicated by TMDB person ID) ---
      const directorEntry = (details.credits?.crew ?? []).find(
        (member) => member.job === "Director"
      );
      const director = directorEntry?.name ?? null;

      const cast = [];
      for (const member of (details.credits?.cast ?? []).slice(0, 8)) {
        let profileImage = null;
        if (member.profile_path && member.id) {
          const castFile = path.join(CAST_PUBLIC_DIR, `${member.id}.jpg`);
          try {
            const dl = await downloadFile(`${TMDB_IMG_BASE}/w342${member.profile_path}`, castFile);
            if (dl.downloaded) stats.castImages++;
            profileImage = `/movies/cast/${member.id}.jpg`;
          } catch {
            profileImage = null;
          }
        }
        cast.push({
          tmdbPersonId: member.id,
          name: member.name,
          character: member.character || null,
          profileImage,
        });
      }

      // --- Official Trailer References (YouTube) ---
      const trailers = (details.videos?.results ?? [])
        .filter((v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser"))
        .slice(0, 3)
        .map((v) => ({
          name: v.name,
          site: v.site,
          key: v.key,
          type: v.type,
          official: Boolean(v.official),
        }));

      const languages = Array.isArray(details.spoken_languages)
        ? details.spoken_languages
            .map((l) => l.english_name || l.name)
            .filter(Boolean)
        : [];

      const genres = Array.isArray(details.genres)
        ? details.genres.map((g) => g.name).filter(Boolean)
        : [];

      return {
        tmdbId: details.id,
        localId: target.localId ?? null,
        slug,
        category: target.category,
        bookable: Boolean(target.bookable),
        title: details.title || target.title,
        originalTitle: details.original_title || null,
        releaseDate: details.release_date || null,
        runtime: typeof details.runtime === "number" && details.runtime > 0 ? details.runtime : null,
        genres,
        languages,
        originalLanguage: details.original_language || null,
        overview: details.overview || null,
        rating: typeof details.vote_average === "number" && details.vote_count > 0 ? Number(details.vote_average.toFixed(1)) : null,
        voteCount: typeof details.vote_count === "number" ? details.vote_count : 0,
        popularity: typeof details.popularity === "number" ? Number(details.popularity.toFixed(2)) : 0,
        certification: extractIndiaCertification(details.release_dates),
        director,
        cast,
        trailers,
        poster: posterUrl,
        backdrop: backdropUrl,
        logo: logoUrl,
      };
    } catch (err) {
      stats.missing.push(`${target.title}: error (${err?.message || "unknown"})`);
      return null;
    }
  });

  const movies = records.filter(Boolean);

  const payload = {
    source: "TMDB",
    attribution:
      "This product uses the TMDB API but is not endorsed or certified by TMDB.",
    importedAt: new Date().toISOString(),
    totalMovies: movies.length,
    movies,
  };

  fs.mkdirSync(path.dirname(CATALOGUE_PATH), { recursive: true });
  fs.writeFileSync(CATALOGUE_PATH, JSON.stringify(payload, null, 2), "utf-8");

  const storageBytes = dirSizeBytes(MOVIES_PUBLIC_DIR);
  const storageMb = (storageBytes / (1024 * 1024)).toFixed(2);

  console.log("=== TMDB IMPORT COMPLETE ===");
  console.log(`Total movies imported: ${movies.length}`);
  console.log(`Total posters downloaded/present: ${stats.posters}`);
  console.log(`Total backdrops downloaded/present: ${stats.backdrops}`);
  console.log(`Total transparent logos downloaded/present: ${stats.logos}`);
  console.log(`New cast portraits downloaded: ${stats.castImages}`);
  console.log(`Total storage consumed (public/movies): ${storageMb} MB`);
  console.log(`Missing assets/notes (${stats.missing.length}):`);
  for (const note of stats.missing) {
    console.log(`  - ${note}`);
  }
}

main().catch((err) => {
  console.error("Import failed:", err?.message || err);
  process.exit(1);
});
