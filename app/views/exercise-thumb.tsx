import { useState } from "react";
import { exerciseSvgUrl } from "../domain/exercise-catalog";

function initialsForName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "EX";
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ""}${words[1]![0] ?? ""}`.toUpperCase();
}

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
  const showImage = Boolean(url) && failedUrl !== url;
  const tileClass = showImage && iconStyle === "light"
    ? "border-black/10 bg-[#f2f3ee]"
    : "border-white/10 bg-white/[0.04]";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl border ${tileClass} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={url!}
          alt=""
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(url)}
          className={`exercise-thumb ${iconStyle === "dark" ? "exercise-thumb-dark" : ""} h-full w-full p-1`}
        />
      ) : (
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
