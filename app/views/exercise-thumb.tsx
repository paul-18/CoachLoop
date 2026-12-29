import { useState } from "react";
import { exerciseSvgUrl } from "../domain/exercise-catalog";

function initialsForName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "EX";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

/** Pictures that already arrived once, so they never start with letters again. */
const arrived = new Set<string>();

export function ExerciseThumb({
  name,
  svg,
  size = 64,
  iconStyle = "light",
  className = "",
}: {
  name: string;
  svg?: string | null;
  size?: number;
  iconStyle?: "light" | "dark";
  className?: string;
}) {
  const url = exerciseSvgUrl(svg);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [, setArrivals] = useState(0);
  const showImage = Boolean(url) && failedUrl !== url;
  const waiting = showImage && !arrived.has(url!);
  const tileClass = showImage && !waiting && iconStyle === "light"
    ? "border-black/10 bg-[#f2f3ee]"
    : "border-white/10 bg-white/[0.04]";

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border ${tileClass} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {showImage && (
        <img
          src={url!}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onLoad={() => { if (waiting) { arrived.add(url!); setArrivals((count) => count + 1); } }}
          onError={() => setFailedUrl(url)}
          className={`exercise-thumb ${iconStyle === "dark" ? "exercise-thumb-dark" : ""} h-full w-full p-1 ${waiting ? "is-waiting" : ""}`}
        />
      )}
      {/* Drawn by CSS, so the letters never count as text of the button around them. */}
      {waiting && <span className="thumb-letters font-black tracking-tight text-[var(--lime)]" data-letters={initialsForName(name)} style={{ fontSize: Math.max(11, Math.round(size * 0.3)) }} />}
      {!showImage && (
        <span
          className="font-black tracking-tight text-[var(--lime)]"
          style={{ fontSize: Math.max(11, Math.round(size * 0.3)) }}
        >
          {initialsForName(name)}
        </span>
      )}
    </span>
  );
}
