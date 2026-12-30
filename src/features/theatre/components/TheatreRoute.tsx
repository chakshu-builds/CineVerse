"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import type { HallKey } from "@/features/theatre/loaders/loadHallModel";

function TheatreLoading() {
  return <div className="h-dvh bg-[#06070a]" aria-busy="true" />;
}

const HallAuditorium = dynamic(
  () => import("@/features/theatre/renderers/HallAuditorium").then(module => module.HallAuditorium),
  { ssr: false, loading: TheatreLoading }
);

export function TheatreRoute({ hall }: { hall: HallKey }) {
  return (
    <Suspense fallback={<TheatreLoading />}>
      <HallAuditorium defaultHall={hall} />
    </Suspense>
  );
}
