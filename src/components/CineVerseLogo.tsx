import Image from "next/image";

export function CineVerseLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5">
      <Image src="/brand/monogram-porcelain.svg" alt="" width={28} height={28} unoptimized />
      <Image
        src="/brand/wordmark-porcelain.svg"
        alt={compact ? "" : "CineVerse"}
        width={118}
        height={20}
        unoptimized
        className={compact ? "hidden h-auto w-[104px] sm:block" : "h-auto w-[104px] sm:w-[118px]"}
      />
    </span>
  );
}
