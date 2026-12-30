import type { MetadataRoute } from "next";
import { siteUrl } from "@/config/site";
import { getMoviesCatalogue } from "@/features/movies/catalogue";

export default function sitemap(): MetadataRoute.Sitemap {
  const urls = new Set([siteUrl]);
  for (const movie of getMoviesCatalogue()) {
    const url = siteUrl + "/movies/" + encodeURIComponent(movie.slug);
    urls.add(url);
    if (movie.bookable) urls.add(url + "/showtimes");
  }
  return [...urls].map(url => ({ url }));
}
