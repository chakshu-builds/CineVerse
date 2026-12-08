"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ShieldAlert } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [status, setStatus] = useState<"loading" | "verified" | "invalid">(
    token ? "loading" : "invalid"
  );

  useEffect(() => {
    if (!token) return;
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then((r) => {
        setStatus(r.ok ? "verified" : "invalid");
      })
      .catch(() => setStatus("invalid"));
  }, [token]);

  return (
    <AuthShell
      eyebrow="Email Verification"
      title={
        status === "verified"
          ? "Email verified"
          : status === "loading"
          ? "Verifying..."
          : "Verification unavailable"
      }
      subtitle={
        status === "verified"
          ? "Your CineVerse account email is confirmed."
          : status === "loading"
          ? "Confirming your single-use verification token."
          : "This verification link is invalid, expired, or has already been used."
      }
    >
      <div className="flex items-center gap-3 rounded-md border border-[#F7F3EE]/12 bg-[#150E11] p-4">
        {status === "verified" ? (
          <CheckCircle2 className="h-5 w-5 text-[#C87890]" />
        ) : (
          <ShieldAlert className="h-5 w-5 text-[#C9B9BE]" />
        )}
        <p className="text-sm text-[#F7F3EE]">
          {status === "verified"
            ? "You can now return to your Personal Cinema Dashboard."
            : status === "loading"
            ? "Please wait a moment..."
            : "Sign in to your dashboard to manage your account."}
        </p>
      </div>

      <div className="mt-5">
        <Link
          href="/dashboard"
          className="inline-flex w-full items-center justify-center rounded-md bg-[#72132F] px-6 py-3 text-xs font-semibold tracking-[0.16em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#8C193B]"
        >
          Go to Cinema Dashboard
        </Link>
      </div>
    </AuthShell>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0D090B]" />}>
      <VerifyEmailContent />
    </Suspense>
  );
}
