export type MovieAvailability = "upcoming" | "screening";

export interface FeaturedMovie {
  id: string;
  title: string;
  tagline: string;
  subtitle: string;
  description: string;
  editorialNote: string;
  genre: string;
  availability: MovieAvailability;
  backdropSrc: string;
  cardSrc?: string;
  hlsStreamSrc: string;
  titleTracking: string;
}

export const SELECTED_MOVIE_STORAGE_KEY = "cineverse_selected_movie";

export const FEATURED_MOVIES: FeaturedMovie[] = [
  {
    id: "doomsday",
    title: "Avengers: Doomsday",
    tagline: "Every era ends in reckoning.",
    subtitle: "Marvel Studios",
    description:
      "When a powerful new threat emerges in the form of Doctor Doom, Earth's mightiest heroes must unite across realities to protect the multiverse. As worlds collide and alliances are tested, an extraordinary battle unfolds that could change the fate of existence forever.",
    editorialNote:
      "Conceived for monumental theatrical scale, pairing sweeping orchestral sound design with large-format widescreen framing.",
    genre: "Sci-Fi · Action",
    availability: "upcoming",
    backdropSrc: "/videos/doomsday-fallback.webp",
    hlsStreamSrc: "/streams/doomsday/master.m3u8?v=360",
    titleTracking: "0.04em",
  },
  {
    id: "ramayana",
    title: "Ramayana",
    tagline: "A timeless legend, forged for the grandest screen.",
    subtitle: "Directed by Nitesh Tiwari",
    description:
      "An epic tale of courage, devotion, sacrifice, and righteousness follows Lord Rama on his extraordinary journey through exile, love, and destiny. As he confronts the mighty Ravana, a legendary battle between good and evil unfolds to restore Dharma and justice.",
    editorialNote:
      "An ambitious theatrical retelling uniting mythic architecture, atmospheric soundscapes, and widescreen visual storytelling.",
    genre: "Mythological · Epic",
    availability: "upcoming",
    backdropSrc: "/videos/ramayana-fallback.webp",
    hlsStreamSrc: "/streams/ramayana/master.m3u8?v=360",
    titleTracking: "0.08em",
  },
  {
    id: "king",
    title: "KING",
    tagline: "The rules belong to him.",
    subtitle: "Shah Rukh Khan · Directed by Siddharth Anand",
    description:
      "Power, ambition and an uncompromising presence. Shah Rukh Khan returns in a high-intensity cinematic experience directed by Siddharth Anand.",
    editorialNote:
      "Starring Shah Rukh Khan and directed by Siddharth Anand — crafted for bold widescreen contrast and commanding auditorium acoustics.",
    genre: "Action · Thriller",
    availability: "screening",
    backdropSrc: "/videos/king-fallback.webp",
    cardSrc: "/videos/king-card.webp",
    hlsStreamSrc: "/streams/king/master.m3u8?v=360",
    titleTracking: "0.08em",
  },
];
