import { useLayoutEffect, useRef, type ReactNode } from "react";

const GUTTER = 8;
const OFFSET = 12;

export function AuditoriumTooltip({ point, children }: {
  point: { x: number; y: number };
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { x, y } = point;

  useLayoutEffect(() => {
    const tooltip = ref.current;
    const visual = tooltip?.offsetParent;
    if (!tooltip || !(visual instanceof HTMLElement)) return;

    const position = () => {
      const area = visual.getBoundingClientRect();
      const { width, height } = tooltip.getBoundingClientRect();
      const localX = x - area.left;
      const localY = y - area.top;
      const isInside = localX >= 0 && localX <= area.width && localY >= 0 && localY <= area.height;
      const candidateX = localX + OFFSET + width <= area.width - GUTTER
        ? localX + OFFSET : localX - width - OFFSET;
      const candidateY = localY - height - OFFSET >= GUTTER
        ? localY - height - OFFSET : localY + OFFSET;
      const clamp = (value: number, extent: number, size: number) =>
        Math.max(GUTTER, Math.min(value, extent - size - GUTTER));

      tooltip.style.left = `${clamp(candidateX, area.width, width)}px`;
      tooltip.style.top = `${clamp(candidateY, area.height, height)}px`;
      tooltip.style.visibility = isInside && width + GUTTER * 2 <= area.width
        && height + GUTTER * 2 <= area.height ? "visible" : "hidden";
    };

    position();
    const observer = new ResizeObserver(position);
    observer.observe(visual);
    observer.observe(tooltip);
    return () => observer.disconnect();
  }, [x, y]);

  return (
    <div
      ref={ref}
      role="tooltip"
      className="booking-seat-tooltip pointer-events-none invisible absolute z-30 w-max rounded-lg border border-[#b29361]/35 bg-[#100d10]/95 px-3 py-2 text-[#F7F3EE] shadow-lg"
    >
      {children}
    </div>
  );
}
