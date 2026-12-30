import { siteUrl, socialImage } from "@/config/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getMovieBySlugOrId } from "@/features/movies/catalogue";
import { ShowtimesView } from "@/features/showtimes/ShowtimesView";
import {
  generateNextSevenIstDates,
  getIstNowParts,
  isScreeningExpired,
} from "@/features/showtimes/showtimeUtils";
import { getScreeningsForMovie } from "@/services/screeningsService";

export const dynamic = "force-dynamic";

interface ShowtimesPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ShowtimesPageProps): Promise<Metadata> {
  const { slug } = await params;
  const movie = getMovieBySlugOrId(slug);
  if (!movie) {
    return { title: "Showtimes Not Found — CineVerse" };
  }
  const title = movie.title + " Showtimes — CineVerse";
  const description = "Select a cinema and showtime for " + movie.title + " on CineVerse.";
  const url = "/movies/" + encodeURIComponent(movie.slug) + "/showtimes";
  const image = new URL(movie.backdrop ?? movie.poster ?? socialImage, siteUrl).href;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url: new URL(url, siteUrl).href, type: "website", siteName: "CineVerse", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function ShowtimesPage({ params }: ShowtimesPageProps) {
  const { slug } = await params;
  const movie = getMovieBySlugOrId(slug);

  if (!movie) {
    notFound();
  }

  const dates = generateNextSevenIstDates();
  const nowParts = getIstNowParts();

  const screenings = getScreeningsForMovie(movie);
  const initialLoadError = false;

  const firstDateWithShow =
    dates.find((d) =>
      screenings.some(
        (s) =>
          s.screeningDate === d.iso &&
          !isScreeningExpired(s.screeningDate, s.showtime, nowParts)
      )
    )?.iso ?? dates[0].iso;

  return (
    <ShowtimesView
      movie={movie}
      dates={dates}
      initialScreenings={screenings}
      initialDate={firstDateWithShow}
      initialLoadError={initialLoadError}
      cityLabel="Mumbai"
    />
  );
}
