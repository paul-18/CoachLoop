"use client";

import { useId, useRef, type TouchEvent } from "react";
import { MALE_BACK, MALE_FRONT } from "@musclemap/assets";
import type { BodyDiagram } from "@musclemap/assets";
import type { MuscleCoverage, MuscleGroup } from "../domain/training-coverage";
import { COVERAGE_LEVELS, coverageColor, type CoverageLevel } from "./coverage-scale";
import { FEMALE_FIGURE_BACK, FEMALE_FIGURE_FRONT, type FemaleFigure } from "./female-figure";

export { COVERAGE_LEVELS, coverageColor };

// Keep labels tied to Coach Loop's existing strength-only mapping.
const front: Record<string, MuscleGroup> = {
  CHEST: "Chest", SHOULDERS_FRONT: "Front delts", SHOULDERS_SIDE: "Side delts",
  BICEPS: "Biceps", TRICEPS: "Triceps", FOREARMS: "Forearms", CORE: "Abs", OBLIQUES: "Abs",
  QUADS: "Quads", CALVES: "Calves",
};
const back: Record<string, MuscleGroup> = {
  SHOULDERS_REAR: "Rear delts", SHOULDERS_SIDE: "Side delts", TRAPEZIUS: "Upper back",
  RHOMBOIDS: "Upper back", LATS: "Lats", TRICEPS: "Triceps", FOREARMS: "Forearms",
  GLUTES: "Glutes", HAMSTRINGS: "Hamstrings", CALVES: "Calves",
};

type Diagram = Pick<BodyDiagram, "id" | "viewBox" | "centerX"> & { outline: ReadonlyArray<{ d: string; side: string }>; muscles: ReadonlyArray<{ d: string; side: string; group: string }>; neckY?: number; head?: FemaleFigure["head"] };

/** The same drawings and muscle names for the share card. */
export const bodyDiagrams = (body: "male" | "female"): Record<"front" | "back", { diagram: Diagram; mapping: Record<string, MuscleGroup> }> => ({
  front: { diagram: body === "female" ? FEMALE_FIGURE_FRONT : MALE_FRONT, mapping: front },
  back: { diagram: body === "female" ? FEMALE_FIGURE_BACK : MALE_BACK, mapping: back },
});

/** Without onSelect it is only a picture: the preview in Settings. */
export function BodyCoverageMap({ coverage, selected = null, onSelect, bodyDiagram = "male", levels = COVERAGE_LEVELS, picked }: { /** Choosing muscles instead of showing sets: these are lit, the rest stay dark. */ picked?: ReadonlySet<MuscleGroup>; bodyDiagram?: "male" | "female"; coverage: MuscleCoverage[]; selected?: MuscleGroup | null; onSelect?: (muscle: MuscleGroup) => void; levels?: readonly CoverageLevel[] }) {
  const mapId = useId();
  // iOS waits after a tap on a drawing to see if it is a double tap, and drops the first of two quick ones. Buttons do not
  // have this, so a tap here is taken as soon as the finger lifts, unless the finger was scrolling.
  const touch = useRef<{ x: number; y: number } | null>(null);
  const tapped = (event: TouchEvent) => {
    const start = touch.current, end = event.changedTouches[0];
    touch.current = null;
    if (!start || !end || !event.cancelable || Math.hypot(end.clientX - start.x, end.clientY - start.y) > 10) return false;
    event.preventDefault();
    return true;
  };
  const byMuscle = new Map(coverage.map((entry) => [entry.muscle, entry]));
  const draw = ({ diagram, mapping }: ReturnType<typeof bodyDiagrams>["front"], x: number, label: string) => {
    const mirror = `translate(${diagram.centerX * 2} 0) scale(-1 1)`;
    const [left, , width, height] = diagram.viewBox.split(" ").map(Number);
    const isFront = !diagram.id.endsWith("back");
    const bodyClip = `${mapId}-${diagram.id}-body`;
    const seenMuscles = new Set<string>();
    // The hair falls over the front of the neck; from behind, the upper back covers it.
    const head = diagram.head && <g className="anatomy-head" aria-hidden="true" pointerEvents="none">{diagram.head.map((path, index) => <path key={index} className={`anatomy-${path.part}`} d={path.d} />)}</g>;
    return <g key={label}>
      <text x={x + 82} y="13" textAnchor="middle">{label}</text>
      <svg x={x} y="18" width="164" height="246" viewBox={diagram.viewBox} aria-label={`${label.toLowerCase()} muscle groups`}>
        {diagram.neckY !== undefined && <defs><clipPath id={bodyClip}><rect x={left} y={diagram.neckY} width={width} height={height} /></clipPath></defs>}
        {/* Keep the anatomical overlay and silhouette in the same coordinate system. */}
        <g clipPath={diagram.neckY === undefined ? undefined : `url(#${bodyClip})`}>
        {diagram.outline.map((path, index) => <g key={`outline-${index}`}>
          <path className="anatomy-silhouette" d={path.d} />
          {path.side === "LEFT" && <path className="anatomy-silhouette" d={path.d} transform={mirror} />}
        </g>)}
        </g>
        {!isFront && head}
        {diagram.muscles.map((path, index) => {
          const muscle = mapping[path.group];
          const entry = muscle && byMuscle.get(muscle);
          const fill = picked ? (muscle && picked.has(muscle) ? levels.at(-2)!.color : "#454c49") : muscle ? coverageColor(entry ?? { muscle, effectiveSets: 0, days: 0 }, levels) : levels[0]!.color;
          const isFirstForMuscle = Boolean(muscle && !seenMuscles.has(muscle));
          if (isFirstForMuscle) seenMuscles.add(muscle!);
          return <g key={`muscle-${index}`}>
            {[undefined, ...(path.side === "LEFT" ? [mirror] : [])].map((transform, side) => {
              const isAccessible = Boolean(onSelect) && isFirstForMuscle && side === 0;
              return <path key={side} d={path.d} transform={transform} fill={fill}
                className={muscle && onSelect ? `anatomy-muscle${(picked ? picked.has(muscle) : selected === muscle) ? " selected" : ""}` : "anatomy-neutral"}
                onClick={muscle && onSelect ? () => onSelect(muscle) : undefined}
                onTouchEnd={muscle && onSelect ? (event) => { if (tapped(event)) onSelect(muscle); } : undefined}
                onKeyDown={muscle && onSelect && isAccessible ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(muscle); } } : undefined}
                role={muscle && isAccessible ? "button" : undefined}
                tabIndex={muscle && isAccessible ? 0 : undefined}
                aria-pressed={muscle && isAccessible ? picked ? picked.has(muscle) : selected === muscle : undefined}
                aria-label={muscle && isAccessible ? picked ? `${muscle} on the picture` : `Show ${muscle} coverage` : undefined}
                aria-hidden={!isAccessible ? "true" : undefined} />;
            })}
          </g>;
        })}
        {isFront && head}
      </svg>
    </g>;
  };

  const figures = bodyDiagrams(bodyDiagram);
  return (
    <div className="w-full">
      <svg className="coverage-body-map" viewBox="0 0 360 270" onTouchStart={onSelect ? (event) => { const first = event.touches[0]; touch.current = first && event.touches.length === 1 ? { x: first.clientX, y: first.clientY } : null; } : undefined} role="group" aria-label={picked ? "Front and back of the body, tap a muscle to pick it" : "Front and back strength coverage from completed lifting sets"}>
        {draw(figures.front, 10, "Front")}
        {draw(figures.back, 186, "Back")}
      </svg>
    </div>
  );
}
