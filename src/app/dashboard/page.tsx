"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Bookmark,
  Calendar,
  CheckCircle2,
  Download,
  Film,
  Lock,
  LogOut,
  Shield,
  Ticket,
  Trash2,
  User,
} from "lucide-react";
import { FEATURED_MOVIES } from "@/data/featuredMovies";
import { downloadDigitalTicketPdf } from "@/lib/client/ticketPdf";

type TabId = "overview" | "bookings" | "watchlist" | "account";

interface DashboardBooking {
  bookingRef: string;
  movieId: string;
  movieTitle: string;
  backdropSrc: string;
  cardSrc: string | null;
  auditoriumName: string;
  screeningDate: string;
  showtime: string;
  language: string;
  guestCount: number;
  subtotalPaise: number;
  feePaise: number;
  totalPaise: number;
  status: string;
  isDemo: boolean;
  confirmedAt: string;
  items: Array<{
    id: string;
    seatId: string;
    seatCode: string;
    category: string;
    pricePaise: number;
  }>;
  ticketCount: number;
  isUpcoming: boolean;
}

interface DashboardWatchlistItem {
  id: string;
  movieId: string;
  notifyMe: boolean;
  createdAt: string;
  movie: {
    id: string;
    slug: string;
    title: string;
    tagline: string;
    genre: string;
    availability: string;
    backdropSrc: string;
    cardSrc: string | null;
    languages: string[];
  };
}

interface DashboardData {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: string | null;
    phone: string | null;
    hasGoogleOAuth: boolean;
    createdAt: string;
  };
  upcomingBookings: DashboardBooking[];
  pastBookings: DashboardBooking[];
  watchlist: DashboardWatchlistItem[];
  notificationPref: {
    emailOptIn: boolean;
    upcomingReleases: boolean;
    bookingUpdates: boolean;
  };
  activeSessionsCount: number;
}

export default function DashboardPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("overview");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingRef, setDownloadingRef] = useState<string | null>(null);

  // Profile form state
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordMsg, setPasswordMsg] = useState<string | null>(null);
  const [passwordErr, setPasswordErr] = useState<string | null>(null);
  const [passwordSaving, setPasswordSaving] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard");
      if (res.status === 401) {
        router.replace("/login?redirect=/dashboard");
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as DashboardData;
      setData(json);
      setProfileName(json.user.name);
      setProfilePhone(json.user.phone ?? "");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  };

  const handleDownloadPdf = async (bookingRef: string) => {
    setDownloadingRef(bookingRef);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(bookingRef)}`);
      if (!res.ok) return;
      const json = await res.json();
      const b = json.booking;
      await downloadDigitalTicketPdf({
        bookingRef: b.bookingRef,
        movieTitle: b.movieTitle,
        screeningDate: b.screeningDate,
        showtime: b.showtime,
        language: b.language,
        auditoriumName: b.auditoriumName,
        guestCount: b.guestCount,
        totalPaise: b.totalPaise,
        items: b.items,
        qrDataUrl: b.tickets?.[0]?.qrDataUrl,
      });
    } finally {
      setDownloadingRef(null);
    }
  };

  const handleWatchlistUpsert = async (movieId: string, notifyMe: boolean) => {
    const res = await fetch("/api/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ movieId, notifyMe }),
    });
    if (res.ok) {
      await loadDashboard();
    }
  };

  const handleWatchlistRemove = async (movieId: string) => {
    const res = await fetch(
      `/api/watchlist?movieId=${encodeURIComponent(movieId)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await loadDashboard();
    }
  };

  const handleToggleNotifPref = async (
    key: "emailOptIn" | "upcomingReleases" | "bookingUpdates",
    value: boolean
  ) => {
    const res = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [key]: value }),
    });
    if (res.ok) {
      await loadDashboard();
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: profileName, phone: profilePhone }),
      });
      const json = await res.json();
      if (res.ok) {
        setProfileMsg("Profile updated.");
        await loadDashboard();
      } else {
        setProfileMsg(json.error ?? "Unable to update profile.");
      }
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordSaving(true);
    setPasswordMsg(null);
    setPasswordErr(null);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPasswordErr(json.error ?? "Unable to change password.");
      } else {
        setPasswordMsg("Password updated and other sessions signed out.");
        setCurrentPassword("");
        setNewPassword("");
        await loadDashboard();
      }
    } finally {
      setPasswordSaving(false);
    }
  };

  if (loading || !data) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0D090B] text-[#C9B9BE]">
        <p className="text-xs tracking-[0.18em] uppercase">
          Loading Cinema Dashboard...
        </p>
      </main>
    );
  }

  const allBookings = [...data.upcomingBookings, ...data.pastBookings];
  const savedMovieIds = new Set(data.watchlist.map((w) => w.movieId));
  const discoverMovies = FEATURED_MOVIES.filter((m) => !savedMovieIds.has(m.id));
  const firstName = data.user.name.split(" ")[0] || data.user.name;

  const renderBookingCard = (b: DashboardBooking) => (
    <article
      key={b.bookingRef}
      className="flex flex-col justify-between gap-5 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5 sm:flex-row sm:items-center"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div
          className="h-24 w-full shrink-0 overflow-hidden rounded border border-[#F7F3EE]/10 bg-[#1B1116] bg-cover bg-center sm:w-36"
          style={{
            backgroundImage: `url('${b.cardSrc || b.backdropSrc}')`,
          }}
        />
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded border border-[#72132F]/60 bg-[#350B1B]/60 px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] text-[#C87890] uppercase">
              {b.bookingRef}
            </span>
            <span className="rounded border border-[#F7F3EE]/15 px-2 py-0.5 text-[10px] tracking-[0.1em] text-[#C9B9BE] uppercase">
              {b.status} · Demo
            </span>
          </div>
          <h3
            className="mt-1.5 text-2xl font-semibold text-[#F7F3EE]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {b.movieTitle}
          </h3>
          <p className="mt-1 text-xs text-[#C9B9BE]">
            {b.screeningDate} · {b.showtime} · {b.language} · {b.auditoriumName}
          </p>
          <p className="mt-1.5 text-xs text-[#F7F3EE]/90">
            Seats:{" "}
            <span className="font-mono text-[#C87890]">
              {b.items.map((i) => `${i.seatCode} (${i.category})`).join(", ")}
            </span>
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-start gap-2.5 border-t border-[#F7F3EE]/10 pt-4 sm:items-end sm:border-t-0 sm:pt-0">
        <div className="text-left sm:text-right">
          <p className="text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
            Demo Total (No payment)
          </p>
          <p className="text-lg font-semibold text-[#F7F3EE]">
            ₹{Math.round(b.totalPaise / 100)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/ticket/${encodeURIComponent(b.bookingRef)}`}
            className="inline-flex items-center gap-1.5 rounded bg-[#72132F] px-3.5 py-2 text-[11px] font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#8C193B]"
          >
            <Ticket className="h-3.5 w-3.5" />
            <span>View Digital Ticket</span>
          </Link>
          <button
            type="button"
            disabled={downloadingRef === b.bookingRef}
            onClick={() => handleDownloadPdf(b.bookingRef)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#F7F3EE]/20 px-3.5 py-2 text-[11px] font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase transition-colors hover:border-[#F7F3EE]/50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {downloadingRef === b.bookingRef ? "Saving..." : "PDF Ticket"}
            </span>
          </button>
        </div>
      </div>
    </article>
  );

  return (
    <main className="min-h-screen bg-[#0D090B] text-[#F7F3EE] selection:bg-[#72132F] selection:text-[#F7F3EE]">
      {/* Header */}
      <header className="border-b border-[#F7F3EE]/10 bg-[#0D090B]">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link
            href="/"
            className="text-sm font-semibold tracking-[0.26em] text-[#F7F3EE] uppercase"
            style={{ fontFamily: "var(--font-display)" }}
          >
            CINEVERSE
          </Link>

          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-xs font-medium tracking-[0.12em] text-[#C9B9BE] uppercase transition-colors hover:text-[#F7F3EE]"
            >
              Browse Films
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[#F7F3EE]/20 px-3.5 py-2 text-[11px] font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase transition-colors hover:border-[#72132F] hover:bg-[#350B1B]/60"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        {/* Welcome Banner */}
        <section className="flex flex-col justify-between gap-4 border-b border-[#F7F3EE]/10 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#C87890] uppercase">
              Personal Cinema Dashboard
            </p>
            <h1
              className="mt-1.5 text-3xl font-semibold text-[#F7F3EE] sm:text-5xl"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Welcome back, {firstName}
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#C9B9BE]">
              <span>{data.user.email}</span>
              <span aria-hidden="true">·</span>
              {data.user.emailVerified ? (
                <span className="inline-flex items-center gap-1 text-[#C87890]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified
                </span>
              ) : (
                <span>Email verification pending (demo mode)</span>
              )}
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex items-center justify-center rounded-md bg-[#72132F] px-5 py-3 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#8C193B]"
          >
            Book New Screening
          </Link>
        </section>

        {/* Navigation Tabs */}
        <nav
          aria-label="Dashboard sections"
          className="no-scrollbar mt-6 flex gap-2 overflow-x-auto border-b border-[#F7F3EE]/10 pb-3"
        >
          {(
            [
              { id: "overview", label: "Overview", icon: Film },
              {
                id: "bookings",
                label: `My Bookings (${allBookings.length})`,
                icon: Ticket,
              },
              {
                id: "watchlist",
                label: `Watchlist (${data.watchlist.length})`,
                icon: Bookmark,
              },
              { id: "account", label: "Account & Security", icon: Shield },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-md px-4 py-2.5 text-xs font-semibold tracking-[0.12em] uppercase transition-colors ${
                  active
                    ? "bg-[#72132F] text-[#F7F3EE]"
                    : "border border-[#F7F3EE]/12 bg-[#120B0E] text-[#C9B9BE] hover:text-[#F7F3EE]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* TAB: OVERVIEW */}
        {tab === "overview" && (
          <div className="mt-8 space-y-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase">
                  Upcoming Screenings
                </p>
                <p
                  className="mt-2 text-3xl font-semibold text-[#F7F3EE]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {data.upcomingBookings.length}
                </p>
              </div>
              <div className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase">
                  Digital Passes
                </p>
                <p
                  className="mt-2 text-3xl font-semibold text-[#F7F3EE]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {allBookings.reduce((sum, b) => sum + b.ticketCount, 0)}
                </p>
              </div>
              <div className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase">
                  Watchlist Films
                </p>
                <p
                  className="mt-2 text-3xl font-semibold text-[#F7F3EE]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {data.watchlist.length}
                </p>
              </div>
            </div>

            <section>
              <div className="mb-4 flex items-center justify-between">
                <h2
                  className="text-2xl font-semibold text-[#F7F3EE]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Upcoming Screenings
                </h2>
                {allBookings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTab("bookings")}
                    className="cursor-pointer text-xs font-semibold tracking-[0.12em] text-[#C87890] uppercase hover:text-[#F7F3EE]"
                  >
                    View All Bookings
                  </button>
                )}
              </div>

              {data.upcomingBookings.length === 0 ? (
                <div className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-8 text-center">
                  <Calendar className="mx-auto h-7 w-7 text-[#C87890]" />
                  <h3
                    className="mt-3 text-2xl font-semibold text-[#F7F3EE]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    No upcoming demo screenings yet
                  </h3>
                  <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#C9B9BE]">
                    Select Avengers: Doomsday, Ramayana, or KING from the cinema showcase to reserve your 3D auditorium seats.
                  </p>
                  <Link
                    href="/"
                    className="mt-5 inline-flex rounded bg-[#72132F] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase hover:bg-[#8C193B]"
                  >
                    Explore Screenings
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {data.upcomingBookings.slice(0, 3).map(renderBookingCard)}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB: MY BOOKINGS */}
        {tab === "bookings" && (
          <div className="mt-8 space-y-8">
            <div className="rounded-md border border-[#72132F]/45 bg-[#350B1B]/30 px-4 py-3 text-xs text-[#C9B9BE]">
              All bookings listed below are interactive demo reservations backed by PostgreSQL. No real payment was processed.
            </div>

            {allBookings.length === 0 ? (
              <div className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-8 text-center">
                <Ticket className="mx-auto h-7 w-7 text-[#C87890]" />
                <p className="mt-3 text-sm text-[#F7F3EE]">
                  You have no confirmed reservations yet.
                </p>
                <Link
                  href="/"
                  className="mt-4 inline-flex rounded bg-[#72132F] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase hover:bg-[#8C193B]"
                >
                  Select a Movie
                </Link>
              </div>
            ) : (
              <>
                {data.upcomingBookings.length > 0 && (
                  <section className="space-y-3">
                    <h2
                      className="text-2xl font-semibold text-[#F7F3EE]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Upcoming Reservations
                    </h2>
                    <div className="space-y-4">
                      {data.upcomingBookings.map(renderBookingCard)}
                    </div>
                  </section>
                )}

                {data.pastBookings.length > 0 && (
                  <section className="space-y-3">
                    <h2
                      className="text-2xl font-semibold text-[#F7F3EE]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Past Reservations
                    </h2>
                    <div className="space-y-4">
                      {data.pastBookings.map(renderBookingCard)}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB: WATCHLIST & ALERTS */}
        {tab === "watchlist" && (
          <div className="mt-8 grid gap-8 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <section>
                <h2
                  className="text-2xl font-semibold text-[#F7F3EE]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Your Watchlist
                </h2>
                {data.watchlist.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-7 text-center">
                    <Bookmark className="mx-auto h-6 w-6 text-[#C87890]" />
                    <p className="mt-2.5 text-sm text-[#F7F3EE]">
                      Your watchlist is empty.
                    </p>
                    <p className="mt-1 text-xs text-[#C9B9BE]">
                      Add upcoming releases below to track screenings and notification preferences.
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    {data.watchlist.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between gap-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-4 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-4">
                          <div
                            className="h-16 w-24 shrink-0 rounded bg-[#1B1116] bg-cover bg-center"
                            style={{
                              backgroundImage: `url('${item.movie.cardSrc || item.movie.backdropSrc}')`,
                            }}
                          />
                          <div>
                            <h3
                              className="text-xl font-semibold text-[#F7F3EE]"
                              style={{ fontFamily: "var(--font-display)" }}
                            >
                              {item.movie.title}
                            </h3>
                            <p className="text-xs text-[#C9B9BE]">
                              {item.movie.genre} ·{" "}
                              {item.movie.availability === "upcoming"
                                ? "Coming Soon"
                                : "Now Screening"}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleWatchlistUpsert(item.movieId, !item.notifyMe)
                            }
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-3 py-1.5 text-[11px] font-semibold tracking-[0.1em] uppercase transition-colors ${
                              item.notifyMe
                                ? "border-[#72132F] bg-[#350B1B]/70 text-[#F7F3EE]"
                                : "border-[#F7F3EE]/20 text-[#C9B9BE]"
                            }`}
                          >
                            <Bell className="h-3.5 w-3.5" />
                            <span>{item.notifyMe ? "Notify On" : "Notify Off"}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleWatchlistRemove(item.movieId)}
                            aria-label={`Remove ${item.movie.title} from watchlist`}
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[#F7F3EE]/15 px-3 py-1.5 text-[11px] font-medium text-[#C9B9BE] transition-colors hover:border-[#72132F] hover:text-[#F7F3EE]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {discoverMovies.length > 0 && (
                <section>
                  <h3 className="text-xs font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase">
                    Add Featured Films
                  </h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {discoverMovies.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[#F7F3EE]/10 bg-[#120B0E] p-3.5"
                      >
                        <div>
                          <p
                            className="text-lg font-semibold text-[#F7F3EE]"
                            style={{ fontFamily: "var(--font-display)" }}
                          >
                            {m.title}
                          </p>
                          <p className="text-[11px] text-[#C9B9BE]">{m.genre}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleWatchlistUpsert(m.id, true)}
                          className="cursor-pointer rounded bg-[#72132F] px-3 py-1.5 text-[11px] font-semibold tracking-[0.1em] text-[#F7F3EE] uppercase hover:bg-[#8C193B]"
                        >
                          + Watchlist
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <aside className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-6">
              <h2
                className="text-2xl font-semibold text-[#F7F3EE]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Notification Preferences
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#C9B9BE]">
                Stored in your CineVerse profile. No external emails are dispatched unless an email provider is configured.
              </p>

              <div className="mt-5 space-y-4">
                <label className="flex cursor-pointer items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#F7F3EE]">
                      Email Notifications Opt-In
                    </p>
                    <p className="text-[11px] text-[#C9B9BE]">
                      Master toggle for premiere & booking notices
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={data.notificationPref.emailOptIn}
                    onChange={(e) =>
                      handleToggleNotifPref("emailOptIn", e.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 accent-[#72132F]"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#F7F3EE]">
                      Upcoming Release Alerts
                    </p>
                    <p className="text-[11px] text-[#C9B9BE]">
                      Notify when watchlist films open bookings
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={data.notificationPref.upcomingReleases}
                    onChange={(e) =>
                      handleToggleNotifPref(
                        "upcomingReleases",
                        e.target.checked
                      )
                    }
                    className="mt-0.5 h-4 w-4 accent-[#72132F]"
                  />
                </label>

                <label className="flex cursor-pointer items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#F7F3EE]">
                      Reservation Updates
                    </p>
                    <p className="text-[11px] text-[#C9B9BE]">
                      Pass updates & screening reminders
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={data.notificationPref.bookingUpdates}
                    onChange={(e) =>
                      handleToggleNotifPref("bookingUpdates", e.target.checked)
                    }
                    className="mt-0.5 h-4 w-4 accent-[#72132F]"
                  />
                </label>
              </div>
            </aside>
          </div>
        )}

        {/* TAB: ACCOUNT & SECURITY */}
        {tab === "account" && (
          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <form
              onSubmit={handleSaveProfile}
              className="space-y-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-6"
            >
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-[#C87890]" />
                <h2
                  className="text-2xl font-semibold text-[#F7F3EE]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Personal Information
                </h2>
              </div>

              <div>
                <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-3.5 py-2.5 text-sm text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Email Address
                </label>
                <input
                  type="email"
                  disabled
                  value={data.user.email}
                  className="mt-1.5 w-full rounded-md border border-[#F7F3EE]/10 bg-[#0D090B]/60 px-3.5 py-2.5 text-sm text-[#C9B9BE]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-3.5 py-2.5 text-sm text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
                />
              </div>

              {profileMsg && (
                <p className="text-xs text-[#C87890]">{profileMsg}</p>
              )}

              <button
                type="submit"
                disabled={profileSaving}
                className="cursor-pointer rounded-md bg-[#72132F] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase hover:bg-[#8C193B] disabled:opacity-60"
              >
                {profileSaving ? "Saving..." : "Save Profile"}
              </button>
            </form>

            <form
              onSubmit={handleChangePassword}
              className="space-y-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-6"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-[#C87890]" />
                  <h2
                    className="text-2xl font-semibold text-[#F7F3EE]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Account Security
                  </h2>
                </div>
                <span className="text-[11px] text-[#C9B9BE]">
                  Active sessions: {data.activeSessionsCount}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Current Password
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  className="mt-1.5 w-full rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-3.5 py-2.5 text-sm text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                  New Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="mt-1.5 w-full rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-3.5 py-2.5 text-sm text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
                />
              </div>

              {passwordErr && (
                <p className="text-xs text-[#C87890]">{passwordErr}</p>
              )}
              {passwordMsg && (
                <p className="text-xs text-[#F7F3EE]">{passwordMsg}</p>
              )}

              <button
                type="submit"
                disabled={passwordSaving}
                className="cursor-pointer rounded-md border border-[#F7F3EE]/25 px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase hover:border-[#72132F] hover:bg-[#350B1B]/60 disabled:opacity-60"
              >
                {passwordSaving ? "Rotating Session..." : "Update Password"}
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}
