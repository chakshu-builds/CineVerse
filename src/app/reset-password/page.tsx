"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      setError("Recovery token is missing or invalid.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Invalid or expired reset link.");
        setSubmitting(false);
        return;
      }
      setDone(true);
      setTimeout(() => {
        router.push("/dashboard");
      }, 1200);
    } catch {
      setError("Network error while resetting password.");
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Set New Password"
      title="Choose a new password"
      subtitle="Completing this reset revokes any previous sessions and signs you in securely."
      footer={
        <Link
          href="/login"
          className="font-semibold text-[#F7F3EE] underline decoration-[#72132F] underline-offset-4 hover:text-[#C87890]"
        >
          Back to sign in
        </Link>
      }
    >
      {done ? (
        <div className="rounded-md border border-[#F7F3EE]/20 bg-[#150E11] p-4 text-sm text-[#F7F3EE]">
          Your password has been updated. Redirecting to your Cinema Dashboard...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="reset-password"
              className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
            >
              New Password (min. 8 characters)
            </label>
            <div className="relative mt-2">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
              <input
                id="reset-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                className="w-full rounded-md border border-[#F7F3EE]/15 bg-[#150E11] py-3 pr-4 pl-10 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="reset-confirm"
              className="block text-[11px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase"
            >
              Confirm Password
            </label>
            <div className="relative mt-2">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C9B9BE]/70" />
              <input
                id="reset-confirm"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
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
            {submitting ? "Updating Password..." : "Update Password"}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0D090B]" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
