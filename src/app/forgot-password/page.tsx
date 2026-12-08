"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Unable to process recovery request.");
      } else {
        setMessage(
          data.message ??
            "If an account exists for that email, password recovery instructions have been prepared."
        );
      }
    } catch {
      setError("Network error while requesting recovery.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Account Recovery"
      title="Reset your password"
      subtitle="Enter the email associated with your CineVerse account. Single-use recovery tokens expire after 30 minutes."
      footer={
        <span>
          Remembered your password?{" "}
          <Link
            href="/login"
            className="font-semibold text-[#F7F3EE] underline decoration-[#72132F] underline-offset-4 hover:text-[#C87890]"
          >
            Return to sign in
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="forgot-email"
            className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
          >
            Email Address
          </label>
          <div className="relative mt-2">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aarav@example.com"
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

        {message && (
          <div
            role="status"
            className="rounded-md border border-[#F7F3EE]/20 bg-[#150E11] px-3.5 py-3 text-xs leading-relaxed text-[#F7F3EE]"
          >
            {message}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full cursor-pointer rounded-md bg-[#72132F] px-6 py-3.5 text-xs font-semibold tracking-[0.16em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#8C193B] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? "Preparing Recovery..." : "Request Recovery Link"}
        </button>
      </form>
    </AuthShell>
  );
}
