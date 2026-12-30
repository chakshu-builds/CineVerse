import trailerAssets from "@/config/trailerAssets.json";
import { APP_CONFIG } from "@/config/app";

export type MovieAvailability = "upcoming" | "screening";

export interface VideoCropMeta {
  sourceWidth: number;
  sourceHeight: number;
  activeWidth: number;
  activeHeight: number;
  topBar: number;
  bottomBar: number;
}

export interface CropPlacement {
  width: number;
  height: number;
  left: number;
  top: number;
}

/**
 * Computes exact pixel dimensions and position to fill a container with a
 * letterboxed video's active footage only, without double-zooming via
 * object-fit: cover. Automatically resolution-independent across lower HLS
 * renditions because crop ratios scale proportionally with activeWidth/Height.
 */
export function computeCropPlacement(
  containerWidth: number,
  containerHeight: number,
  crop: VideoCropMeta,
  focalPosition = "center center",
  isPortraitMobile = false
): CropPlacement {
  if (containerWidth <= 0 || containerHeight <= 0) {
    return { width: 0, height: 0, left: 0, top: 0 };
  }

  // On narrow portrait mobile viewports, avoid extreme horizontal cropping
  // of characters; fit active width cleanly so the backdrop frames the rest.
  const activeRatio = crop.activeWidth / crop.activeHeight;
  const containerRatio = containerWidth / containerHeight;
  const excessivePortraitCrop = isPortraitMobile && containerRatio < activeRatio * 0.45;

  const coverScale = excessivePortraitCrop
    ? containerWidth / crop.activeWidth
    : Math.max(
        containerWidth / crop.activeWidth,
        containerHeight / crop.activeHeight
      );

  const renderWidth = crop.sourceWidth * coverScale;
  const renderHeight = crop.sourceHeight * coverScale;
  const activeRenderHeight = crop.activeHeight * coverScale;
  const scaledTopBar = crop.topBar * coverScale;

  // Horizontal alignment (center by default)
  const lowerFocal = focalPosition.toLowerCase();
  let xFactor = 0.5;
  if (lowerFocal.includes("left")) xFactor = 0;
  else if (lowerFocal.includes("right")) xFactor = 1;

  // Vertical alignment within active footage (clamped so baked-in bars stay hidden)
  let yFactor = 0.5;
  if (lowerFocal.includes("top")) yFactor = 0;
  else if (lowerFocal.includes("bottom")) yFactor = 1;

  const left = (containerWidth - renderWidth) * xFactor;
  const activeOffsetY = excessivePortraitCrop
    ? (containerHeight - activeRenderHeight) * 0.35
    : (containerHeight - activeRenderHeight) * yFactor;
  const top = activeOffsetY - scaledTopBar;

  return { width: renderWidth, height: renderHeight, left, top };
}

export interface FeaturedMovie {
  id: string;
  title: string;
  tagline: string;
  subtitle: string;
  description: string;
  /** Concise 1-2 line synopsis derived from description (no abrupt ellipsis). */
  shortSynopsis?: string;
  editorialNote: string;
  genre: string;
  availability: MovieAvailability;
  backdropSrc: string;
  cardSrc?: string;
  /** Optional transparent title logo (e.g. /movie-logos/doomsday.png). Only set when asset exists. */
  titleLogo?: string;
  /** Optional dedicated 16:9 thumbnail (e.g. /movie-thumbnails/doomsday.webp). Only set when asset exists. */
  thumbnail?: string;
  /** Optional CSS object-position value for hero video/backdrop focal framing. */
  focalPosition?: string;
  /** Measured source & active-footage dimensions for exact black-bar cropping. */
  crop: VideoCropMeta;
  /** Optional desktop media stage aspect ratio (defaults to "16 / 9"). */
  mediaAspectRatio?: "16 / 9" | "2.39 / 1";
  /** Optional curated homepage trailer preview window (seconds). Full trailer stays intact elsewhere. */
  previewStart?: number;
  previewEnd?: number;
  previewSegments?: Array<{ start: number; end: number }>;
  trailerPath: string;
  titleTracking: string;
}

export const SELECTED_MOVIE_STORAGE_KEY = APP_CONFIG.storageKeys.selectedMovie;

export const FEATURED_MOVIES: FeaturedMovie[] = [
  {
    id: "king",
    title: "KING",
    tagline: "The rules belong to him.",
    subtitle: "Shah Rukh Khan · Directed by Siddharth Anand",
    description:
      "Power, ambition and an uncompromising presence. Shah Rukh Khan returns in a high-intensity cinematic experience directed by Siddharth Anand.",
    shortSynopsis:
      "Power, ambition, and an uncompromising presence collide in a high-intensity action thriller.",
    editorialNote:
      "Starring Shah Rukh Khan and directed by Siddharth Anand — crafted for bold widescreen contrast and commanding auditorium acoustics.",
    genre: "Action · Thriller",
    availability: "screening",
    backdropSrc: "/videos/king-fallback.webp",
    cardSrc: "/videos/king-card.webp",
    thumbnail: "/movie-thumbnails/king.jpg",
    titleLogo: "/movies/king/logo.png",
    focalPosition: "center top",
    crop: {
      sourceWidth: 1280,
      sourceHeight: 720,
      activeWidth: 1280,
      activeHeight: 536,
      topBar: 92,
      bottomBar: 92,
    },
    previewStart: 28,
    previewEnd: 58,
    trailerPath: trailerAssets.king,
    titleTracking: "0.08em",
  },
  {
    id: "ramayana",
    title: "Ramayana",
    tagline: "A timeless legend, forged for the grandest screen.",
    subtitle: "Directed by Nitesh Tiwari",
    description:
      "An epic tale of courage, devotion, sacrifice, and righteousness follows Lord Rama on his extraordinary journey through exile, love, and destiny. As he confronts the mighty Ravana, a legendary battle between good and evil unfolds to restore Dharma and justice.",
    shortSynopsis:
      "Lord Rama journeys through exile, love, and destiny before confronting Ravana to restore Dharma and justice.",
    editorialNote:
      "An ambitious theatrical retelling uniting mythic architecture, atmospheric soundscapes, and widescreen visual storytelling.",
    genre: "Mythological · Epic",
    availability: "upcoming",
    backdropSrc: "/videos/ramayana-fallback.webp",
    thumbnail: "/movie-thumbnails/ramayana.jpg",
    titleLogo: "/movies/ramayana/logo.png",
    focalPosition: "center center",
    crop: {
      sourceWidth: 1280,
      sourceHeight: 720,
      activeWidth: 1280,
      activeHeight: 676,
      topBar: 22,
      bottomBar: 22,
    },
    previewStart: 75,
    previewEnd: 108,
    trailerPath: trailerAssets.ramayana,
    titleTracking: "0.08em",
  },
  {
    id: "doomsday",
    title: "Avengers: Doomsday",
    tagline: "Every era ends in reckoning.",
    subtitle: "Marvel Studios",
    description:
      "When a powerful new threat emerges in the form of Doctor Doom, Earth's mightiest heroes must unite across realities to protect the multiverse. As worlds collide and alliances are tested, an extraordinary battle unfolds that could change the fate of existence forever.",
    shortSynopsis:
      "As Doctor Doom threatens the multiverse, Earth's mightiest heroes must unite across realities to protect existence.",
    editorialNote:
      "Conceived for monumental theatrical scale, pairing sweeping orchestral sound design with large-format widescreen framing.",
    genre: "Sci-Fi · Action",
    availability: "upcoming",
    backdropSrc: "/videos/doomsday-fallback.webp",
    thumbnail: "/movie-thumbnails/doomsday.jpg",
    titleLogo: "/movies/avengers-doomsday/logo.png",
    focalPosition: "center center",
    crop: {
      sourceWidth: 1920,
      sourceHeight: 1080,
      activeWidth: 1920,
      activeHeight: 804,
      topBar: 138,
      bottomBar: 138,
    },
    previewStart: 72,
    previewEnd: 102,
    trailerPath: trailerAssets.doomsday,
    titleTracking: "0.04em",
  },
];
