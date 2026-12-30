import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(ROOT, ".env.local");
const CATALOGUE_PATH = path.join(ROOT, "src", "features", "movies", "catalogue.json");

const TMDB_BASE = "https://api.themoviedb.org/3";
const CONCURRENCY = 5;

// Existing local HLS streams preserved as primary homepage/playback sources
const LOCAL_HLS_BY_LOCAL_ID = {
  doomsday: "/streams/doomsday/master.m3u8?v=360",
  ramayana: "/streams/ramayana/master.m3u8?v=360",
  king: "/streams/king/master.m3u8?v=360",
};

const EXCLUDED_KEYWORDS = [
  "interview",
  "review",
  "reaction",
  "fan edit",
  "fan made",
  "fan-made",
  "behind the scenes",
  "bts",
  "featurette",
  "making of",
  "bloopers",
  "gag reel",
  "press conference",
  "explained",
  "breakdown",
];

function loadEnvLocalKey() {
  if (process.env.TMDB_API_KEY?.trim()) {
    return process.env.TMDB_API_KEY.trim();
  }
  if (!fs.existsSync(ENV_LOCAL_PATH)) return null;
  const content = fs.readFileSync(ENV_LOCAL_PATH, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    if (line.slice(0, eqIdx).trim() !== "TMDB_API_KEY") continue;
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

async function fetchWithRetry(url, headers = {}, retries = 3) {
  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { headers });
      if (res.status === 429 || res.status >= 500) {
        await new Promise((r) => setTimeout(r, 600 * attempt));
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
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

async function fetchMovieVideos(tmdbId, apiKey, language) {
  const url = new URL(`${TMDB_BASE}/movie/${tmdbId}/videos`);
  const isBearer = apiKey.length > 60 && apiKey.includes(".");
  if (!isBearer) {
    url.searchParams.set("api_key", apiKey);
  }
  if (language) {
    url.searchParams.set("language", language);
  }
  const headers = isBearer
    ? { Authorization: `Bearer ${apiKey}`, Accept: "application/json" }
    : { Accept: "application/json" };
  const res = await fetchWithRetry(url.toString(), headers);
  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
}

async function fetchMovieVideosWithFallback(tmdbId, apiKey, originalLanguage) {
  const langs = [
    null,
    originalLanguage ? `${originalLanguage}-IN` : null,
    originalLanguage || null,
    "en-US",
    "hi-IN",
  ].filter((v, idx, arr) => arr.indexOf(v) === idx);

  const combined = [];
  const seenKeys = new Set();
  for (const lang of langs) {
    const batch = await fetchMovieVideos(tmdbId, apiKey, lang);
    for (const v of batch) {
      if (v?.key && !seenKeys.has(v.key)) {
        seenKeys.add(v.key);
        combined.push(v);
      }
    }
    if (combined.some((v) => v.site === "YouTube" && !isExcludedVideo(v))) {
      break;
    }
  }
  return combined;
}

function isExcludedVideo(video) {
  const type = String(video.type || "").toLowerCase();
  if (type !== "trailer" && type !== "teaser") return true;
  const title = String(video.name || "").toLowerCase();
  return EXCLUDED_KEYWORDS.some((kw) => title.includes(kw));
}

function scoreCandidate(video, originalLang) {
  const name = String(video.name || "").toLowerCase();
  const type = String(video.type || "").toLowerCase();
  const lang = String(video.iso_639_1 || "").toLowerCase();
  const official = Boolean(video.official);

  let score = 0;

  // Priority hierarchy:
  // 1. Official Trailer
  // 2. Official Final Trailer
  // 3. Official Teaser
  // 4. Other publisher-provided trailer references
  if (official && type === "trailer" && name.includes("final trailer")) {
    score += 920;
  } else if (official && type === "trailer" && name.includes("official trailer")) {
    score += 1000;
  } else if (official && type === "trailer") {
    score += 950;
  } else if (official && type === "teaser") {
    score += 750;
  } else if (type === "trailer") {
    score += 550;
  } else if (type === "teaser") {
    score += 350;
  }

  // Prefer original language or English
  if (originalLang && lang === originalLang.toLowerCase()) score += 80;
  else if (lang === "en") score += 70;

  // Prefer YouTube
  if (video.site === "YouTube") score += 50;

  // Slight recency preference
  if (video.published_at) {
    const ts = Date.parse(video.published_at);
    if (Number.isFinite(ts)) {
      score += Math.min(20, Math.floor((ts - Date.UTC(2000, 0, 1)) / (1000 * 60 * 60 * 24 * 365)));
    }
  }

  return score;
}

function selectBestTrailer(videos, originalLanguage) {
  const candidates = videos.filter(
    (v) => v.site === "YouTube" && typeof v.key === "string" && v.key.trim().length > 0 && !isExcludedVideo(v)
  );
  if (candidates.length === 0) return null;

  candidates.sort((a, b) => scoreCandidate(b, originalLanguage) - scoreCandidate(a, originalLanguage));
  const best = candidates[0];
  const key = best.key.trim();

  return {
    videoId: best.id || key,
    videoKey: key,
    title: best.name || "Official Trailer",
    provider: best.site || "YouTube",
    official: Boolean(best.official),
    language: best.iso_639_1 || null,
    publishedAt: best.published_at || null,
    videoType: best.type || "Trailer",
    embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(key)}?rel=0&modestbranding=1`,
    thumbnailUrl: `https://i.ytimg.com/vi/${encodeURIComponent(key)}/hqdefault.jpg`,
    sourceType: "youtube",
  };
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

async function main() {
  const apiKey = loadEnvLocalKey();
  if (!apiKey) {
    console.error("TMDB_API_KEY is missing in .env.local and process environment.");
    process.exit(1);
  }
  if (!fs.existsSync(CATALOGUE_PATH)) {
    console.error("catalogue.json not found. Run npm run import:movies first.");
    process.exit(1);
  }

  const catalogue = JSON.parse(fs.readFileSync(CATALOGUE_PATH, "utf-8"));
  const movies = Array.isArray(catalogue.movies) ? catalogue.movies : [];

  const stats = {
    processed: 0,
    officialTrailers: 0,
    teasersFallback: 0,
    noTrailer: [],
    localPreserved: [],
  };

  await runPool(movies, CONCURRENCY, async (movie) => {
    stats.processed++;

    const localHls = movie.localId ? LOCAL_HLS_BY_LOCAL_ID[movie.localId] : null;
    if (localHls) {
      stats.localPreserved.push(movie.localId);
      movie.localTrailerSrc = localHls;
    }

    // Incremental: skip network fetch if trailer metadata is already populated
    if (movie.trailer?.videoKey) {
      const type = String(movie.trailer.videoType || "").toLowerCase();
      if (type === "trailer" && movie.trailer.official) stats.officialTrailers++;
      else if (type === "teaser") stats.teasersFallback++;
      return;
    }

    try {
      const videos = await fetchMovieVideosWithFallback(movie.tmdbId, apiKey, movie.originalLanguage);
      const selected = selectBestTrailer(videos, movie.originalLanguage);
      if (selected) {
        movie.trailer = selected;
        const type = String(selected.videoType || "").toLowerCase();
        if (type === "trailer" && selected.official) stats.officialTrailers++;
        else if (type === "teaser") stats.teasersFallback++;
      } else {
        movie.trailer = null;
        if (!localHls) {
          stats.noTrailer.push(movie.title);
        }
      }
    } catch (err) {
      movie.trailer = movie.trailer ?? null;
      if (!localHls) {
        stats.noTrailer.push(`${movie.title} (fetch error: ${err?.message || "unknown"})`);
      }
    }
  });

  catalogue.trailersImportedAt = new Date().toISOString();
  fs.writeFileSync(CATALOGUE_PATH, JSON.stringify(catalogue, null, 2), "utf-8");

  console.log("=== TMDB TRAILER IMPORT COMPLETE ===");
  console.log(`Total movies processed: ${stats.processed}`);
  console.log(`Official trailers found: ${stats.officialTrailers}`);
  console.log(`Teasers used as fallbacks: ${stats.teasersFallback}`);
  console.log(`Existing local trailers preserved (${stats.localPreserved.length}): ${stats.localPreserved.join(", ")}`);
  console.log(`Movies without trailers (${stats.noTrailer.length}):`);
  for (const name of stats.noTrailer) {
    console.log(`  - ${name}`);
  }
}

main().catch((err) => {
  console.error("Trailer import failed:", err?.message || err);
  process.exit(1);
});
