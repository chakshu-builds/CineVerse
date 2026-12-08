"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail, Phone, User } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get("redirect") || "/dashboard";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [emailOptIn, setEmailOptIn] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, password, emailOptIn }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to create account.");
        setSubmitting(false);
        return;
      }
      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("Network error while creating account.");
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="New Patron"
      title="Create CineVerse Account"
      subtitle="Save your watchlist, manage screening alerts, and keep every digital cinema pass in one private archive."
      footer={
        <span>
          Already have an account?{" "}
          <Link
            href={`/login${redirectTo !== "/dashboard" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
            className="font-semibold text-[#F7F3EE] underline decoration-[#72132F] underline-offset-4 hover:text-[#C87890]"
          >
            Sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="reg-name"
            className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
          >
            Full Name
          </label>
          <div className="relative mt-1.5">
            <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
            <input
              id="reg-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Mehta"
              className="w-full rounded-md border border-[#F7F3EE]/15 bg-[#150E11] py-3 pr-4 pl-10 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-email"
            className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
          >
            Email Address
          </label>
          <div className="relative mt-1.5">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
            <input
              id="reg-email"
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
            htmlFor="reg-phone"
            className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
          >
            Phone Number (Optional)
          </label>
          <div className="relative mt-1.5">
            <Phone className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
            <input
              id="reg-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full rounded-md border border-[#F7F3EE]/15 bg-[#150E11] py-3 pr-4 pl-10 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="reg-password"
            className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
          >
            Password (min. 8 characters)
          </label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
            <input
              id="reg-password"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a strong password"
              className="w-full rounded-md border border-[#F7F3EE]/15 bg-[#150E11] py-3 pr-4 pl-10 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
            />
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-xs text-[#C9B9BE]">
          <input
            type="checkbox"
            checked={emailOptIn}
            onChange={(e) => setEmailOptIn(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#F7F3EE]/30 bg-[#150E11] accent-[#72132F]"
          />
          <span>
            Save preference for upcoming premiere notifications (demo preference; no emails are sent without an email provider).
          </span>
        </label>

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
          {submitting ? "Creating Account..." : "Create Account"}
        </button>
      </form>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0D090B]" />}>
      <RegisterForm />
    </Suspense>
  );
}
