"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/dashboard";
  const oauthError = searchParams.get("error");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    oauthError ? "Google sign-in could not be completed. Please try email sign-in." : null
  );

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.authenticated) {
          router.replace(redirectTo);
          return;
        }
        setGoogleEnabled(Boolean(d.googleOAuthEnabled));
      })
      .catch(() => {});
  }, [router, redirectTo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Invalid email or password.");
        setSubmitting(false);
        return;
      }
      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("Network error while signing in.");
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Member Access"
      title="Sign in to CineVerse"
      subtitle="Access your personal cinema dashboard, digital passes, watchlist, and release alerts. Guest bookings from this browser will link automatically."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            New to CineVerse?{" "}
            <Link
              href={`/register${redirectTo !== "/dashboard" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
              className="font-semibold text-[#F7F3EE] underline decoration-[#72132F] underline-offset-4 hover:text-[#C87890]"
            >
              Create an account
            </Link>
          </span>
          <Link
            href="/forgot-password"
            className="text-[#C9B9BE] hover:text-[#F7F3EE]"
          >
            Forgot password?
          </Link>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
          >
            Email Address
          </label>
          <div className="relative mt-2">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aarav@example.com"
              className="w-full rounded-md border border-[#F7F3EE]/15 bg-[#150E11] py-3 pr-4 pl-10 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
          >
            Password
          </label>
          <div className="relative mt-2">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-md border border-[#F7F3EE]/15 bg-[#150E11] py-3 pr-4 pl-10 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-[#72132F] bg-[#350B1B]/60 px-3.5 py-2.5 text-xs text-[#F7F3EE]"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full cursor-pointer rounded-md bg-[#72132F] px-6 py-3.5 text-xs font-semibold tracking-[0.16em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#8C193B] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Signing In..." : "Sign In"}
        </button>

        {googleEnabled && (
          <div className="pt-2">
            <div className="relative my-3 flex items-center">
              <div className="flex-grow border-t border-[#F7F3EE]/10" />
              <span className="px-3 text-[10px] tracking-[0.16em] text-[#C9B9BE] uppercase">
                Or
              </span>
              <div className="flex-grow border-t border-[#F7F3EE]/10" />
            </div>
            <a
              href="/api/auth/google"
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[#F7F3EE]/20 bg-[#150E11] px-4 py-3 text-xs font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase transition-colors hover:border-[#F7F3EE]/45"
            >
              Continue with Google
            </a>
          </div>
        )}
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0D090B]" />}>
      <LoginForm />
    </Suspense>
  );
}
