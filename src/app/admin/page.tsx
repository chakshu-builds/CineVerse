"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Armchair,
  BarChart3,
  CalendarClock,
  Download,
  Film,
  LayoutDashboard,
  LogOut,
  QrCode,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
} from "lucide-react";
import { AdminScannerPanel } from "@/components/admin/AdminScannerPanel";
import { AdminSeatManager } from "@/components/admin/AdminSeatManager";

type AdminModule =
  | "overview"
  | "scanner"
  | "movies"
  | "screenings"
  | "seats"
  | "reservations"
  | "customers"
  | "analytics"
  | "settings"
  | "audit";

interface AdminAuthState {
  mfaEnabled: boolean;
  mfaVerified: boolean;
  role: string;
  permissions: string[];
}

export default function AdminWorkspacePage() {
  const router = useRouter();
  const [authState, setAuthState] = useState<AdminAuthState | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<AdminModule>("overview");

  // MFA Gate state
  const [mfaCode, setMfaCode] = useState("");
  const [mfaSetup, setMfaSetup] = useState<{
    secret: string;
    qrDataUrl: string;
  } | null>(null);
  const [mfaErr, setMfaErr] = useState<string | null>(null);

  // Module data states
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [movies, setMovies] = useState<Array<Record<string, unknown>>>([]);
  const [screenings, setScreenings] = useState<Array<Record<string, unknown>>>([]);
  const [auditoriums, setAuditoriums] = useState<Array<Record<string, unknown>>>([]);
  const [reservations, setReservations] = useState<Array<Record<string, unknown>>>([]);
  const [resSearch, setResSearch] = useState("");
  const [customers, setCustomers] = useState<Array<Record<string, unknown>>>([]);
  const [analytics, setAnalytics] = useState<Record<string, unknown> | null>(null);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  // Create Screening form
  const [newScr, setNewScr] = useState({
    movieId: "doomsday",
    auditoriumId: "aud_imax_grand",
    screeningDate: "2026-12-15",
    showtime: "18:00",
    endTime: "20:45",
    language: "English",
    format: "IMAX / Laser",
  });

  // Create Movie form
  const [newMovie, setNewMovie] = useState({
    id: "",
    title: "",
    tagline: "",
    subtitle: "2026 · IMAX",
    description: "",
    genre: "Sci-Fi · Action",
    availability: "now-showing",
    backdropSrc: "/backdrops/doomsday.webp",
    hlsStreamSrc: "/Streams/doomsday/master.m3u8",
    languages: "English, Hindi",
  });

  const hasPerm = useCallback(
    (perm: string) => authState?.permissions.includes(perm) ?? false,
    [authState]
  );

  const checkAdminAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/mfa");
      if (res.status === 401) {
        setNeedsLogin(true);
        setAuthState(null);
        setLoading(false);
        return;
      }
      if (res.status === 403) {
        const json = await res.json();
        setAuthError(json.error ?? "Administrative permissions required.");
        setNeedsLogin(false);
        setLoading(false);
        return;
      }
      const json = (await res.json()) as AdminAuthState;
      setNeedsLogin(false);
      setAuthError(null);
      setAuthState(json);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAdminAuth();
  }, [checkAdminAuth]);

  const loadOverview = useCallback(async () => {
    const qs = new URLSearchParams();
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    const res = await fetch(`/api/admin/overview?${qs.toString()}`);
    if (res.ok) setOverview(await res.json());
  }, [fromDate, toDate]);

  const loadScreenings = useCallback(async () => {
    const res = await fetch("/api/admin/screenings");
    if (res.ok) {
      const j = await res.json();
      setScreenings(j.screenings ?? []);
      setAuditoriums(j.auditoriums ?? []);
    }
  }, []);

  const loadReservations = useCallback(async () => {
    const qs = resSearch ? `?q=${encodeURIComponent(resSearch)}` : "";
    const res = await fetch(`/api/admin/reservations${qs}`);
    if (res.ok) {
      const j = await res.json();
      setReservations(j.reservations ?? []);
    }
  }, [resSearch]);

  useEffect(() => {
    if (!authState || (authState.mfaEnabled && !authState.mfaVerified)) return;
    let active = true;

    if (activeTab === "overview") {
      const qs = new URLSearchParams();
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      fetch(`/api/admin/overview?${qs.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => active && j && setOverview(j));
    }
    if (activeTab === "scanner" || activeTab === "seats" || activeTab === "screenings") {
      fetch("/api/admin/screenings")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!active || !j) return;
          setScreenings(j.screenings ?? []);
          setAuditoriums(j.auditoriums ?? []);
        });
    }
    if (activeTab === "movies") {
      fetch("/api/admin/movies")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => active && j && setMovies(j.movies ?? []));
    }
    if (activeTab === "reservations") {
      const qs = resSearch ? `?q=${encodeURIComponent(resSearch)}` : "";
      fetch(`/api/admin/reservations${qs}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => active && j && setReservations(j.reservations ?? []));
    }
    if (activeTab === "customers") {
      fetch("/api/admin/customers")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => active && j && setCustomers(j.customers ?? []));
    }
    if (activeTab === "analytics") {
      fetch("/api/admin/analytics")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => active && j && setAnalytics(j));
    }
    if (activeTab === "settings") {
      fetch("/api/admin/settings")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => active && j && setSettings(j.settings ?? null));
    }
    if (activeTab === "audit") {
      fetch("/api/admin/audit-logs")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => active && j && setAuditLogs(j.logs ?? []));
    }
    return () => {
      active = false;
    };
  }, [activeTab, authState, fromDate, toDate, resSearch]);

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaErr(null);
    const res = await fetch("/api/admin/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "verify",
        code: mfaCode,
        ...(mfaSetup ? { secret: mfaSetup.secret } : {}),
      }),
    });
    const j = await res.json();
    if (!res.ok) {
      setMfaErr(j.error ?? "Invalid TOTP code.");
      return;
    }
    setMfaSetup(null);
    setMfaCode("");
    await checkAdminAuth();
  };

  const handleStartMfaSetup = async () => {
    const res = await fetch("/api/admin/mfa", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "setup" }),
    });
    if (res.ok) {
      const j = await res.json();
      setMfaSetup({ secret: j.secret, qrDataUrl: j.qrDataUrl });
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginSubmitting(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const j = await res.json();
      if (!res.ok) {
        setAuthError(j.error ?? "Invalid administrator credentials.");
        setLoginSubmitting(false);
        return;
      }
      await checkAdminAuth();
    } finally {
      setLoginSubmitting(false);
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0D090B] text-[#C9B9BE]">
        <p className="text-xs tracking-[0.2em] uppercase">
          Verifying Administrator Access...
        </p>
      </main>
    );
  }

  if (needsLogin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0D090B] px-5 text-[#F7F3EE]">
        <form
          onSubmit={handleAdminLogin}
          className="w-full max-w-md space-y-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-7"
        >
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#C87890] uppercase">
            CineVerse Operations
          </p>
          <h1
            className="text-3xl font-semibold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Administrator Sign In
          </h1>
          <div>
            <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
              Email Address
            </label>
            <input
              id="admin-login-email"
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className="mt-1.5 w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3.5 py-2.5 text-sm text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
              Password
            </label>
            <input
              id="admin-login-password"
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="mt-1.5 w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3.5 py-2.5 text-sm text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
            />
          </div>
          {authError && <p className="text-xs text-[#C87890]">{authError}</p>}
          <button
            type="submit"
            disabled={loginSubmitting}
            className="w-full cursor-pointer rounded bg-[#72132F] py-3 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#8C193B] disabled:opacity-60"
          >
            {loginSubmitting ? "Signing In..." : "Sign In"}
          </button>
        </form>
      </main>
    );
  }

  if (authError || !authState) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-[#0D090B] px-6 text-center text-[#F7F3EE]">
        <p className="text-xs font-semibold tracking-[0.2em] text-[#C87890] uppercase">
          Access Restricted
        </p>
        <h1
          className="mt-2 text-4xl font-semibold"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {authError ?? "Forbidden"}
        </h1>
        <Link
          href="/"
          className="mt-6 rounded bg-[#72132F] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase"
        >
          Return to Theatre
        </Link>
      </main>
    );
  }

  // MFA Gate when enabled and not yet verified for current session
  if (authState.mfaEnabled && !authState.mfaVerified) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#0D090B] px-5 text-[#F7F3EE]">
        <form
          onSubmit={handleVerifyMfa}
          className="w-full max-w-md space-y-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-7"
        >
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#C87890] uppercase">
            Administrator MFA Required
          </p>
          <h1
            className="text-3xl font-semibold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Enter 6-digit TOTP code
          </h1>
          <input
            type="text"
            inputMode="numeric"
            required
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="000000"
            className="w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-4 py-3 text-center font-mono text-lg tracking-[0.3em] text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
          />
          {mfaErr && <p className="text-xs text-[#C87890]">{mfaErr}</p>}
          <button
            type="submit"
            className="w-full cursor-pointer rounded bg-[#72132F] py-3 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#8C193B]"
          >
            Verify &amp; Enter Admin
          </button>
        </form>
      </main>
    );
  }

  const allNavItems: Array<{
    id: AdminModule;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard, visible: true },
    { id: "scanner", label: "Ticket Scanner", icon: QrCode, visible: hasPerm("TICKET_SCAN") },
    { id: "movies", label: "Movies", icon: Film, visible: hasPerm("MOVIE_MANAGE") },
    { id: "screenings", label: "Screenings", icon: CalendarClock, visible: hasPerm("SCREENING_MANAGE") },
    { id: "seats", label: "2D Seat Manager", icon: Armchair, visible: hasPerm("SEAT_BLOCK") },
    { id: "reservations", label: "Reservations", icon: Ticket, visible: hasPerm("RESERVATION_VIEW") },
    { id: "customers", label: "Customers & Roles", icon: Users, visible: hasPerm("CUSTOMER_VIEW") },
    { id: "analytics", label: "Analytics & CSV", icon: BarChart3, visible: hasPerm("ANALYTICS_EXPORT") },
    { id: "settings", label: "Cinema Settings", icon: Settings, visible: hasPerm("SETTINGS_MANAGE") },
    { id: "audit", label: "Audit Logs", icon: Activity, visible: hasPerm("AUDIT_VIEW") },
  ];
  const navItems = allNavItems.filter((n) => n.visible);

  const metrics = (overview?.metrics ?? {}) as Record<string, number>;
  const moviePop = (overview?.moviePopularity ?? []) as Array<{
    movieId: string;
    title: string;
    reservations: number;
    seats: number;
    demoValuePaise: number;
  }>;
  const maxPop = Math.max(1, ...moviePop.map((m) => m.reservations));

  return (
    <div className="flex min-h-screen bg-[#0D090B] text-[#F7F3EE] selection:bg-[#72132F]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#F7F3EE]/10 bg-[#0D090B] lg:flex">
        <div className="border-b border-[#F7F3EE]/10 px-6 py-5">
          <Link
            href="/"
            className="text-sm font-semibold tracking-[0.26em] text-[#F7F3EE] uppercase"
            style={{ fontFamily: "var(--font-display)" }}
          >
            CINEVERSE
          </Link>
          <p className="mt-1 text-[10px] font-semibold tracking-[0.18em] text-[#C87890] uppercase">
            Operations · {authState.role}
          </p>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActionBanner(null);
                  setActiveTab(item.id);
                }}
                className={`flex w-full cursor-pointer items-center gap-2.5 rounded-md px-3.5 py-2.5 text-left text-xs font-medium tracking-[0.06em] transition-colors ${
                  active
                    ? "bg-[#72132F] text-[#F7F3EE]"
                    : "text-[#C9B9BE] hover:bg-[#170E12] hover:text-[#F7F3EE]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[#F7F3EE]/10 p-4">
          {!authState.mfaEnabled && (
            <button
              type="button"
              onClick={handleStartMfaSetup}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-[#72132F]/60 bg-[#350B1B]/50 py-2 text-[11px] font-semibold tracking-[0.1em] text-[#F7F3EE] uppercase hover:bg-[#72132F]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Enable TOTP MFA</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-[#F7F3EE]/15 py-2 text-[11px] font-semibold tracking-[0.1em] text-[#C9B9BE] uppercase hover:text-[#F7F3EE]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Mobile/Context Header */}
        <header className="border-b border-[#F7F3EE]/10 bg-[#0D090B] px-5 py-4 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#C87890] uppercase">
                CineVerse Operations Workspace · Asia/Kolkata (IST)
              </p>
              <h1
                className="text-2xl font-semibold text-[#F7F3EE] sm:text-3xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {navItems.find((n) => n.id === activeTab)?.label ?? "Admin"}
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleLogout}
                className="rounded border border-[#F7F3EE]/15 px-3 py-1.5 text-[11px] font-medium tracking-[0.1em] text-[#C9B9BE] uppercase hover:text-[#F7F3EE] lg:hidden"
              >
                Logout
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Nav */}
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 cursor-pointer rounded px-3 py-1.5 text-[11px] font-semibold tracking-[0.08em] uppercase ${
                  activeTab === item.id
                    ? "bg-[#72132F] text-[#F7F3EE]"
                    : "border border-[#F7F3EE]/15 text-[#C9B9BE]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>

        <main className="flex-1 space-y-6 p-5 lg:p-8">
          {/* Optional MFA Enrollment Modal */}
          {mfaSetup && (
            <form
              onSubmit={handleVerifyMfa}
              className="rounded-lg border border-[#72132F] bg-[#120B0E] p-5"
            >
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={mfaSetup.qrDataUrl}
                  alt="TOTP MFA QR"
                  className="h-36 w-36 rounded border border-[#F7F3EE]/15 bg-[#F7F3EE] p-1"
                />
                <div className="space-y-3">
                  <p className="text-xs font-semibold tracking-[0.14em] text-[#C87890] uppercase">
                    Enroll Authenticator App (TOTP)
                  </p>
                  <p className="font-mono text-xs text-[#C9B9BE]">
                    Secret: {mfaSetup.secret}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      required
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      placeholder="6-digit code"
                      className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 font-mono text-xs text-[#F7F3EE]"
                    />
                    <button
                      type="submit"
                      className="cursor-pointer rounded bg-[#72132F] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase"
                    >
                      Confirm MFA
                    </button>
                    <button
                      type="button"
                      onClick={() => setMfaSetup(null)}
                      className="cursor-pointer rounded border border-[#F7F3EE]/20 px-3 py-2 text-xs text-[#C9B9BE]"
                    >
                      Cancel
                    </button>
                  </div>
                  {mfaErr && <p className="text-xs text-[#C87890]">{mfaErr}</p>}
                </div>
              </div>
            </form>
          )}

          {actionBanner && (
            <div className="rounded-md border border-[#72132F]/60 bg-[#350B1B]/40 px-4 py-2.5 text-xs text-[#F7F3EE]">
              {actionBanner}
            </div>
          )}

          {/* OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end gap-3 rounded-lg border border-[#F7F3EE]/10 bg-[#120B0E] p-4">
                <div>
                  <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                    From (IST)
                  </label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="mt-1 rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-1.5 text-xs text-[#F7F3EE]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                    To (IST)
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="mt-1 rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-1.5 text-xs text-[#F7F3EE]"
                  />
                </div>
                <button
                  type="button"
                  onClick={loadOverview}
                  className="cursor-pointer rounded bg-[#72132F] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase"
                >
                  Apply Filter
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                  { label: "Total Demo Reservations", value: metrics.totalReservations ?? 0 },
                  { label: "Today (IST)", value: metrics.todaysReservations ?? 0 },
                  { label: "Upcoming Screenings", value: metrics.upcomingScreenings ?? 0 },
                  {
                    label: "Occupancy",
                    value: `${metrics.occupancyPercent ?? 0}%`,
                  },
                  { label: "Available Seats", value: metrics.availableSeats ?? 0 },
                  { label: "Reserved Seats", value: metrics.bookedSeats ?? 0 },
                  {
                    label: "Demo Booking Value",
                    value: `₹${Math.round((metrics.demoBookingValuePaise ?? 0) / 100)}`,
                  },
                  {
                    label: "Real Payment Revenue",
                    value: "₹0 (Demo Mode)",
                  },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-4"
                  >
                    <p className="text-[10px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                      {kpi.label}
                    </p>
                    <p
                      className="mt-2 text-2xl font-semibold text-[#F7F3EE]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
                  <h2
                    className="text-xl font-semibold text-[#F7F3EE]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Movie Popularity (Confirmed Demo Reservations)
                  </h2>
                  <div className="mt-4 space-y-3">
                    {moviePop.length === 0 ? (
                      <p className="text-xs text-[#C9B9BE]">No confirmed reservations in range.</p>
                    ) : (
                      moviePop.map((m) => (
                        <div key={m.movieId} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span>{m.title}</span>
                            <span className="text-[#C9B9BE]">
                              {m.reservations} bookings · {m.seats} seats
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded bg-[#0D090B]">
                            <div
                              className="h-full bg-[#72132F]"
                              style={{ width: `${Math.round((m.reservations / maxPop) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                <section className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
                  <h2
                    className="text-xl font-semibold text-[#F7F3EE]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Recent Reservation Activity
                  </h2>
                  <div className="mt-4 space-y-2.5">
                    {((overview?.recentActivity ?? []) as Array<Record<string, unknown>>).map(
                      (r) => (
                        <div
                          key={String(r.bookingRef)}
                          className="flex items-center justify-between border-b border-[#F7F3EE]/8 pb-2 text-xs"
                        >
                          <div>
                            <span className="font-mono text-[#C87890]">
                              {String(r.bookingRef)}
                            </span>{" "}
                            · {String(r.movieTitle)}
                            <p className="text-[11px] text-[#C9B9BE]">
                              {String(r.screeningDate)} {String(r.showtime)} ·{" "}
                              {(r.seats as string[]).join(", ")}
                            </p>
                          </div>
                          <span className="font-semibold">
                            ₹{Math.round(Number(r.totalPaise) / 100)}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TICKET SCANNER */}
          {activeTab === "scanner" && (
            <AdminScannerPanel
              screenings={screenings.map((s) => ({
                id: String(s.id),
                movieTitle: String(s.movieTitle),
                screeningDate: String(s.screeningDate),
                showtime: String(s.showtime),
                auditoriumName: String(s.auditoriumName),
              }))}
            />
          )}

          {/* MOVIES */}
          {activeTab === "movies" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch("/api/admin/movies", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      ...newMovie,
                      languages: newMovie.languages.split(",").map((s) => s.trim()).filter(Boolean),
                    }),
                  });
                  const j = await res.json();
                  if (!res.ok) setActionBanner(j.error ?? "Failed to create movie.");
                  else {
                    setActionBanner(`Added movie ${j.movie.title}`);
                    const mr = await fetch("/api/admin/movies");
                    if (mr.ok) setMovies((await mr.json()).movies ?? []);
                  }
                }}
                className="grid gap-3 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5 sm:grid-cols-3"
              >
                <input
                  placeholder="Slug ID (e.g. dune-3)"
                  required
                  value={newMovie.id}
                  onChange={(e) => setNewMovie({ ...newMovie, id: e.target.value })}
                  className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
                <input
                  placeholder="Movie Title"
                  required
                  value={newMovie.title}
                  onChange={(e) => setNewMovie({ ...newMovie, title: e.target.value })}
                  className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
                <input
                  placeholder="Tagline"
                  required
                  value={newMovie.tagline}
                  onChange={(e) => setNewMovie({ ...newMovie, tagline: e.target.value })}
                  className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
                <input
                  placeholder="Description"
                  required
                  value={newMovie.description}
                  onChange={(e) => setNewMovie({ ...newMovie, description: e.target.value })}
                  className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs sm:col-span-2"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded bg-[#72132F] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase"
                >
                  + Add Movie
                </button>
              </form>

              <div className="space-y-3">
                {movies.map((m) => (
                  <div
                    key={String(m.id)}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-4"
                  >
                    <div>
                      <p className="text-xs text-[#C87890]">
                        {String(m.id)} · Order #{String(m.displayOrder)} ·{" "}
                        {m.isActive ? "PUBLISHED" : "UNPUBLISHED"}
                      </p>
                      <h3
                        className="text-xl font-semibold"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        {String(m.title)}
                      </h3>
                      <p className="text-xs text-[#C9B9BE]">{String(m.tagline)}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch("/api/admin/movies", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: m.id,
                              isActive: !m.isActive,
                            }),
                          });
                          if (res.ok) {
                            const mr = await fetch("/api/admin/movies");
                            if (mr.ok) setMovies((await mr.json()).movies ?? []);
                          }
                        }}
                        className="cursor-pointer rounded border border-[#F7F3EE]/20 px-3 py-1.5 text-xs uppercase hover:border-[#72132F]"
                      >
                        {m.isActive ? "Unpublish" : "Publish"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SCREENINGS */}
          {activeTab === "screenings" && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch("/api/admin/screenings", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(newScr),
                  });
                  const j = await res.json();
                  if (!res.ok) setActionBanner(j.error ?? "Unable to create screening.");
                  else {
                    setActionBanner("Created screening with 250 auditorium seats.");
                    await loadScreenings();
                  }
                }}
                className="grid gap-3 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5 sm:grid-cols-4"
              >
                <select
                  value={newScr.movieId}
                  onChange={(e) => setNewScr({ ...newScr, movieId: e.target.value })}
                  className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                >
                  <option value="doomsday">Avengers: Doomsday</option>
                  <option value="ramayana">Ramayana</option>
                  <option value="king">KING</option>
                </select>
                <select
                  value={newScr.auditoriumId}
                  onChange={(e) => setNewScr({ ...newScr, auditoriumId: e.target.value })}
                  className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                >
                  {auditoriums.map((a) => (
                    <option key={String(a.id)} value={String(a.id)}>
                      {String(a.name)}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={newScr.screeningDate}
                  onChange={(e) => setNewScr({ ...newScr, screeningDate: e.target.value })}
                  className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    type="time"
                    value={newScr.showtime}
                    onChange={(e) => setNewScr({ ...newScr, showtime: e.target.value })}
                    className="w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-2 py-2 text-xs"
                  />
                  <input
                    type="time"
                    value={newScr.endTime}
                    onChange={(e) => setNewScr({ ...newScr, endTime: e.target.value })}
                    className="w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-2 py-2 text-xs"
                  />
                </div>
                <input
                  value={newScr.language}
                  onChange={(e) => setNewScr({ ...newScr, language: e.target.value })}
                  placeholder="Language"
                  className="rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="cursor-pointer rounded bg-[#72132F] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase sm:col-span-3"
                >
                  + Schedule Screening
                </button>
              </form>

              <div className="overflow-x-auto rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#F7F3EE]/10 text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                    <tr>
                      <th className="px-4 py-3">Movie</th>
                      <th className="px-4 py-3">Date &amp; IST</th>
                      <th className="px-4 py-3">Auditorium</th>
                      <th className="px-4 py-3">Seats</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {screenings.map((s) => (
                      <tr key={String(s.id)} className="border-b border-[#F7F3EE]/6">
                        <td className="px-4 py-3 font-medium">{String(s.movieTitle)}</td>
                        <td className="px-4 py-3">
                          {String(s.screeningDate)} · {String(s.showtime)}–{String(s.endTime)}
                        </td>
                        <td className="px-4 py-3 text-[#C9B9BE]">{String(s.auditoriumName)}</td>
                        <td className="px-4 py-3">
                          {String(s.bookedSeats)} booked · {String(s.blockedSeats)} blocked
                        </td>
                        <td className="px-4 py-3">{String(s.status)}</td>
                        <td className="px-4 py-3">
                          {s.status === "ACTIVE" && (
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch("/api/admin/screenings", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ id: s.id, status: "CANCELLED" }),
                                });
                                await loadScreenings();
                              }}
                              className="cursor-pointer rounded border border-[#72132F] px-2.5 py-1 text-[10px] uppercase"
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2D SEAT MANAGER */}
          {activeTab === "seats" && (
            <AdminSeatManager
              screenings={screenings.map((s) => ({
                id: String(s.id),
                movieTitle: String(s.movieTitle),
                screeningDate: String(s.screeningDate),
                showtime: String(s.showtime),
                auditoriumName: String(s.auditoriumName),
              }))}
              canEdit={hasPerm("SEAT_BLOCK")}
            />
          )}

          {/* RESERVATIONS */}
          {activeTab === "reservations" && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  value={resSearch}
                  onChange={(e) => setResSearch(e.target.value)}
                  placeholder="Search booking ref, name, or email..."
                  className="flex-1 rounded border border-[#F7F3EE]/15 bg-[#120B0E] px-3.5 py-2 text-xs text-[#F7F3EE]"
                />
                <button
                  type="button"
                  onClick={loadReservations}
                  className="cursor-pointer rounded bg-[#72132F] px-4 py-2 text-xs font-semibold tracking-[0.12em] uppercase"
                >
                  Search
                </button>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#F7F3EE]/10 text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                    <tr>
                      <th className="px-4 py-3">Ref</th>
                      <th className="px-4 py-3">Movie &amp; Show</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Seats</th>
                      <th className="px-4 py-3">Demo Amount</th>
                      <th className="px-4 py-3">Status</th>
                      {hasPerm("RESERVATION_CANCEL") && <th className="px-4 py-3">Action</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {reservations.map((r) => (
                      <tr key={String(r.bookingRef)} className="border-b border-[#F7F3EE]/6">
                        <td className="px-4 py-3 font-mono text-[#C87890]">
                          {String(r.bookingRef)}
                        </td>
                        <td className="px-4 py-3">
                          {String(r.movieTitle)}
                          <p className="text-[11px] text-[#C9B9BE]">
                            {String(r.screeningDate)} {String(r.showtime)}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          {String(r.customerName)}
                          <p className="text-[11px] text-[#C9B9BE]">{String(r.customerEmail)}</p>
                        </td>
                        <td className="px-4 py-3">{(r.seats as string[]).join(", ")}</td>
                        <td className="px-4 py-3">
                          ₹{Math.round(Number(r.totalPaise) / 100)}
                        </td>
                        <td className="px-4 py-3">{String(r.status)}</td>
                        {hasPerm("RESERVATION_CANCEL") && (
                          <td className="px-4 py-3">
                            {r.status === "CONFIRMED" && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await fetch(
                                    `/api/admin/reservations/${encodeURIComponent(String(r.bookingRef))}/cancel`,
                                    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }
                                  );
                                  if (res.ok) {
                                    setActionBanner(`Cancelled ${String(r.bookingRef)} and released seats.`);
                                    await loadReservations();
                                  }
                                }}
                                className="cursor-pointer rounded border border-[#72132F] px-2.5 py-1 text-[10px] uppercase"
                              >
                                Cancel
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CUSTOMERS */}
          {activeTab === "customers" && (
            <div className="overflow-x-auto rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#F7F3EE]/10 text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                  <tr>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Bookings</th>
                    {hasPerm("CUSTOMER_SUSPEND") && <th className="px-4 py-3">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {customers.map((c) => (
                    <tr key={String(c.id)} className="border-b border-[#F7F3EE]/6">
                      <td className="px-4 py-3 font-medium">{String(c.name)}</td>
                      <td className="px-4 py-3 text-[#C9B9BE]">{String(c.email)}</td>
                      <td className="px-4 py-3">{String(c.role)}</td>
                      <td className="px-4 py-3">{String(c.status)}</td>
                      <td className="px-4 py-3">{String(c.bookingCount)}</td>
                      {hasPerm("CUSTOMER_SUSPEND") && (
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={async () => {
                              const nextStatus = c.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";
                              const res = await fetch("/api/admin/customers", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  action: "set_status",
                                  userId: c.id,
                                  status: nextStatus,
                                }),
                              });
                              if (res.ok) {
                                const cr = await fetch("/api/admin/customers");
                                if (cr.ok) setCustomers((await cr.json()).customers ?? []);
                              }
                            }}
                            className="cursor-pointer rounded border border-[#F7F3EE]/20 px-2.5 py-1 text-[10px] uppercase"
                          >
                            {c.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* ANALYTICS & CSV */}
          {activeTab === "analytics" && analytics && (
            <div className="space-y-6">
              <div className="flex items-center justify-between rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
                <div>
                  <p className="text-xs text-[#C9B9BE]">
                    Export confirmed &amp; cancelled demo reservations (formula-injection protected).
                  </p>
                </div>
                <a
                  href="/api/admin/analytics/export"
                  className="inline-flex items-center gap-2 rounded bg-[#72132F] px-4 py-2.5 text-xs font-semibold tracking-[0.12em] uppercase"
                >
                  <Download className="h-4 w-4" />
                  <span>Export CSV</span>
                </a>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
                  <h2
                    className="text-xl font-semibold"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Seat Category Popularity
                  </h2>
                  <div className="mt-4 space-y-2 text-xs">
                    {((analytics.byCategory ?? []) as Array<Record<string, unknown>>).map((c) => (
                      <div key={String(c.category)} className="flex justify-between border-b border-[#F7F3EE]/8 pb-2">
                        <span>{String(c.category)}</span>
                        <span>
                          {String(c.seats)} seats · ₹{Math.round(Number(c.demoValuePaise) / 100)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
                  <h2
                    className="text-xl font-semibold"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Ticket Check-In Statistics
                  </h2>
                  <div className="mt-4 space-y-2 text-xs">
                    {((analytics.ticketStats ?? []) as Array<Record<string, unknown>>).map((t) => (
                      <div key={String(t.status)} className="flex justify-between border-b border-[#F7F3EE]/8 pb-2">
                        <span>{String(t.status)}</span>
                        <span>{String(t.count)}</span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* SETTINGS */}
          {activeTab === "settings" && settings && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await fetch("/api/admin/settings", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    cinemaName: settings.cinemaName,
                    contactEmail: settings.contactEmail,
                    contactPhone: settings.contactPhone,
                    holdDurationMinutes: Number(settings.holdDurationMinutes),
                    demoFeePaise: Number(settings.demoFeePaise),
                    maxSeatsPerBooking: Number(settings.maxSeatsPerBooking),
                    cancellationPolicy: settings.cancellationPolicy,
                  }),
                });
                const j = await res.json();
                if (res.ok) {
                  setSettings(j.settings);
                  setActionBanner("Cinema settings saved.");
                } else {
                  setActionBanner(j.error ?? "Failed to update settings.");
                }
              }}
              className="grid max-w-2xl gap-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-6 sm:grid-cols-2"
            >
              <div>
                <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Cinema Name
                </label>
                <input
                  value={String(settings.cinemaName ?? "")}
                  onChange={(e) => setSettings({ ...settings, cinemaName: e.target.value })}
                  className="mt-1 w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Contact Email
                </label>
                <input
                  value={String(settings.contactEmail ?? "")}
                  onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
                  className="mt-1 w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Hold Duration (Minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={Number(settings.holdDurationMinutes ?? 5)}
                  onChange={(e) =>
                    setSettings({ ...settings, holdDurationMinutes: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Demo Fee (Paise)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  value={Number(settings.demoFeePaise ?? 2900)}
                  onChange={(e) =>
                    setSettings({ ...settings, demoFeePaise: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                  Cancellation Policy
                </label>
                <textarea
                  rows={2}
                  value={String(settings.cancellationPolicy ?? "")}
                  onChange={(e) =>
                    setSettings({ ...settings, cancellationPolicy: e.target.value })
                  }
                  className="mt-1 w-full rounded border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="cursor-pointer rounded bg-[#72132F] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase sm:col-span-2"
              >
                Save Cinema Settings
              </button>
            </form>
          )}

          {/* AUDIT LOGS */}
          {activeTab === "audit" && (
            <div className="overflow-x-auto rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#F7F3EE]/10 text-[10px] tracking-[0.14em] text-[#C9B9BE] uppercase">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Event</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Target</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.map((l) => (
                    <tr key={String(l.id)} className="border-b border-[#F7F3EE]/6">
                      <td className="px-4 py-2.5 text-[#C9B9BE]">
                        {new Date(String(l.createdAt)).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#C87890]">
                        {String(l.eventType)}
                      </td>
                      <td className="px-4 py-2.5">
                        {l.actor
                          ? `${(l.actor as Record<string, string>).email} (${String(l.actorRole)})`
                          : String(l.actorRole ?? "SYSTEM")}
                      </td>
                      <td className="px-4 py-2.5 text-[#C9B9BE]">
                        {l.targetType ? `${String(l.targetType)}:${String(l.targetId)}` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
