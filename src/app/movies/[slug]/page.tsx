import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getMovieBySlugOrId,
  getMoviesCatalogue,
} from "@/features/movies/catalogue";
import { MovieDetailsView } from "@/features/movies/MovieDetailsView";
import { getAvailableFormatsForMovie } from "@/services/screeningsService";

interface MovieDetailsPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  return getMoviesCatalogue().map((movie) => ({
    slug: movie.slug,
  }));
}

export async function generateMetadata({
  params,
}: MovieDetailsPageProps): Promise<Metadata> {
  const { slug } = await params;
  const movie = getMovieBySlugOrId(slug);
  if (!movie) {
    return { title: "Movie Not Found — CineVerse" };
  }
  return {
    title: `${movie.title} — CineVerse`,
    description:
      movie.overview ?? `Discover ${movie.title} on CineVerse.`,
  };
}

export default async function MovieDetailsPage({
  params,
}: MovieDetailsPageProps) {
  const { slug } = await params;
  const movie = getMovieBySlugOrId(slug);

  if (!movie) {
    notFound();
  }

  const { formats: availableFormats, hasActiveScreenings } =
    getAvailableFormatsForMovie(movie);

  return (
    <MovieDetailsView
      movie={movie}
      availableFormats={availableFormats}
      hasActiveScreenings={hasActiveScreenings}
    />
  );
}
