export interface PosterItem {
  id: number;
  src: string;
  title: string;
}

export const MOVIE_POSTERS: PosterItem[] = [
  { id: 1, src: "/posters/poster-18.webp", title: "Interstellar" },
  { id: 2, src: "/posters/poster-13.webp", title: "Dune" },
  { id: 3, src: "/posters/poster-27.webp", title: "Oppenheimer" },
  { id: 4, src: "/posters/poster-32.webp", title: "The Batman" },
  { id: 5, src: "/posters/poster-07.webp", title: "Avatar" },
  { id: 6, src: "/posters/poster-17.webp", title: "Inception" },
  { id: 7, src: "/posters/poster-19.webp", title: "Jawan" },
  { id: 8, src: "/videos/king-card.webp", title: "KING" },
  { id: 9, src: "/posters/poster-36.webp", title: "RRR" },
  { id: 10, src: "/posters/poster-10.webp", title: "Blade Runner 2049" },
  { id: 11, src: "/posters/poster-33.webp", title: "The Dark Knight" },
  { id: 12, src: "/posters/poster-26.webp", title: "Mad Max: Fury Road" },
  { id: 13, src: "/posters/poster-30.webp", title: "Spider-Man: Across the Spider-Verse" },
  { id: 14, src: "/posters/poster-34.webp", title: "Top Gun: Maverick" },
  { id: 15, src: "/posters/poster-15.webp", title: "Everything Everywhere All at Once" },
  { id: 16, src: "/posters/poster-28.webp", title: "Parasite" },
  { id: 17, src: "/posters/poster-20.webp", title: "John Wick: Chapter 4" },
  { id: 18, src: "/posters/poster-16.webp", title: "Gladiator" },
  { id: 19, src: "/posters/poster-31.webp", title: "Tenet" },
  { id: 20, src: "/posters/poster-14.webp", title: "Dunkirk" },
  { id: 21, src: "/posters/poster-06.webp", title: "Avatar: The Way of Water" },
  { id: 22, src: "/posters/poster-12.webp", title: "Dune: Part Two" },
  { id: 23, src: "/posters/poster-29.webp", title: "Pathaan" },
  { id: 24, src: "/posters/poster-04.webp", title: "Animal" },
  { id: 25, src: "/posters/poster-08.webp", title: "Baahubali 2: The Conclusion" },
  { id: 26, src: "/posters/poster-22.webp", title: "KGF: Chapter 2" },
  { id: 27, src: "/posters/poster-02.webp", title: "3 Idiots" },
  { id: 28, src: "/posters/poster-11.webp", title: "Dangal" },
  { id: 29, src: "/posters/poster-35.webp", title: "Zindagi Na Milegi Dobara" },
  { id: 30, src: "/posters/poster-09.webp", title: "Bajirao Mastani" },
  { id: 31, src: "/posters/poster-25.webp", title: "Lagaan" },
  { id: 32, src: "/posters/poster-03.webp", title: "Andhadhun" },
  { id: 33, src: "/posters/poster-01.webp", title: "12th Fail" },
  { id: 34, src: "/posters/poster-21.webp", title: "Joker" },
  { id: 35, src: "/posters/poster-05.webp", title: "Arrival" },
  { id: 36, src: "/posters/poster-24.webp", title: "La La Land" },
];

export const COLUMN_COUNT = 14;

export const POSTER_COLUMNS: PosterItem[][] = Array.from({ length: COLUMN_COUNT }, (_, colIdx) => {
  const col: PosterItem[] = [];
  for (let i = 0; i < 6; i++) {
    col.push(MOVIE_POSTERS[(colIdx * 5 + i * 3) % MOVIE_POSTERS.length]);
  }
  return col;
});
