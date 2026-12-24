/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
import { useLocalDay } from "../pwa/use-local-day";

import { Activity, Backpack, BarChart3, ChevronLeft, ChevronRight, ChevronDown, Footprints, Pencil, RotateCcw, Save, Scale, Trash2, Waves, X } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { validMeasurementDate } from "../domain/training-workflow";

import { Button } from "@/components/ui/button";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

import { ActivityHistory, WaistTracking, MonthlyReview } from "./training-review";

import { coverageColor, COVERAGE_LEVELS } from "./coverage-scale";
import { MuscleMappingDialog } from "./muscle-mapping-settings";
const BodyCoverageMap = lazy(() => import("./body-coverage-map").then((m) => ({ default: m.BodyCoverageMap })));
import { convertWeight, strengthRecords } from "../domain/training-metrics";
import { buildExerciseTrends, localDateDaysEarlier, RECENT_STRENGTH_WINDOW_DAYS, type TrendPoint, type TrendSeries } from "../domain/training-insights";
import { coverageForLastDays, coverageSources, unmappedExerciseNamesLastDays, type MuscleGroup } from "../domain/training-coverage";
import { weeklyTrainingSignals } from "../domain/training-snapshot";
import { benchmarkAttempts, benchmarkDueDate } from "../domain/benchmarks";
import { strengthComparisons, strengthProfile } from "../domain/strength-profile";
import { exerciseComparisons } from "../domain/exercise-comparison";
import { weeklyProgressSummary } from "../domain/weekly-summary";
import { exerciseHistoryFor } from "../domain/exercise-history";

import { DEFAULT_PROGRESS_SECTIONS, PROGRESS_SECTION_OPTIONS, type ProgressSection } from "../domain/display-preferences";
import { weeklyCards, weeklyLoggedLabels } from "../domain/weekly-cards";
import { bodyweightTrendSeries } from "../domain/progress-trends";
import { DisplayPreferences, type UpdateSettings } from "./display-preferences";
import { localDate, type BodyweightEntry, type CardioEntry, type TrainingState, type Unit } from "../domain/training-types";

import { formatDate, summarizeWorkout, EmptyPanel } from "./shared";

const trendColors = ["var(--lime)", "var(--series-2)", "var(--series-3)"];

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(`${value}T12:00:00`));
}

function StrengthCoverageCard({
  state,
  today,
  onSaveMuscleMapping,
}: {
  state: TrainingState;
  today: string;
  onSaveMuscleMapping?: (name: string, target: { primary: MuscleGroup[]; secondary: MuscleGroup[] } | null) => void;
}) {
  const coverage = useMemo(() => coverageForLastDays(state, 7, today), [state, today]);
  const [selected, setSelected] = useState<MuscleGroup | null>(null);
  const [mappingExercise, setMappingExercise] = useState<string | null>(null);
  const active = selected ? coverage.find((entry) => entry.muscle === selected) : undefined;
  const sources = useMemo(() => selected ? coverageSources(state, selected, 7, today) : [], [state, selected, today]);
  const unmappedExercises = unmappedExerciseNamesLastDays(state, 7, today);
  return <section className="progress-panel coverage-panel">
    <div className="coverage-heading"><div><p className="eyebrow">Last 7 days</p><h2>Strength coverage</h2></div><div className="coverage-scale" role="group" aria-label="Coverage: charcoal is none; bronze through pale gold means more completed set credit"><span>Less</span><div className="coverage-swatches">{COVERAGE_LEVELS.map(level => <i key={level.label} style={{ background: level.color }} title={`${level.label} effective sets`} />)}</div><span>More</span></div></div>
    <p className="coverage-scale-note">Charcoal → gold: 0 · under 4 · 4–&lt;7 · 7–&lt;10 · 10+ effective sets. Coverage counts completed working sets, not effort intensity.</p><div className="coverage-illustration"><Suspense fallback={<div className="w-full" role="status" aria-label="Loading muscle map"><div className="coverage-body-map-skeleton" />{/* Same buttons, unseen: the page below must not move when the map arrives. */}<div className="invisible mt-3 flex flex-wrap gap-1.5" aria-hidden="true">{coverage.map((entry) => <button key={entry.muscle} type="button" tabIndex={-1} disabled className="min-h-11 rounded-full border px-3 text-xs font-bold">{entry.muscle}</button>)}</div></div>}><BodyCoverageMap bodyDiagram={state.settings.bodyDiagram ?? "male"} coverage={coverage} selected={selected} onSelect={setSelected} /></Suspense></div>
    {active ? (
      <>
        <div className="coverage-detail">
          <div>
            <span className="coverage-selected-label">Selected muscle</span>
            <h3>{active.muscle}</h3>
            <p>{active.days} training day{active.days === 1 ? "" : "s"}</p>
          </div>
          <strong>{active.effectiveSets % 1 ? active.effectiveSets.toFixed(1) : active.effectiveSets}<small> effective sets</small></strong>
        </div>
        {sources.length > 0 && (
          <details className="coverage-method">
            <summary>Sources ({sources.length})</summary>
            <div className="mt-2 space-y-1">
              {sources.map((item) => (
                <p key={item.id} className="text-xs text-white/50">{formatDate(item.date)} · {item.exercise} · {item.sets} {item.sets === 1 ? "set" : "sets"} = {item.effective} credited</p>
              ))}
            </div>
          </details>
        )}
      </>
    ) : <p className="coverage-scale-note">Tap a muscle to see its effective sets and contributing exercises.</p>}
    {unmappedExercises.length > 0 && onSaveMuscleMapping && (
      <div className="coverage-unmapped" aria-label="Unmapped exercises">
        <p className="coverage-unmapped-title">Unmapped exercises ({unmappedExercises.length}) · tap to assign muscles</p>
        <div className="coverage-unmapped-chips">
          {unmappedExercises.map((name) => (
            <button key={name} type="button" onClick={() => setMappingExercise(name)} className="coverage-unmapped-chip">
              <span>{name}</span>
              <em>Map</em>
            </button>
          ))}
        </div>
      </div>
    )}
    <details className="coverage-details-drawer" data-v162="coverage-details-drawer">
      <summary>
        <span>All muscles &amp; how sets count</span>
        <ChevronDown className="size-4 opacity-60" aria-hidden="true" />
      </summary>
      <div className="coverage-list">
        {coverage.map((entry) => (
          <button type="button" key={entry.muscle} onClick={() => setSelected(entry.muscle)} className={entry.muscle === selected ? "active" : ""} aria-pressed={entry.muscle === selected}>
            <i style={{ background: coverageColor(entry) }} />
            <span>{entry.muscle}</span>
            <em>{entry.effectiveSets % 1 ? entry.effectiveSets.toFixed(1) : entry.effectiveSets}</em>
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-white/55">
        Uses built-in movement rules and your custom mappings (Progress or Settings). Completed working sets add 1 set to primary muscles and 0.5 to secondary; warm-ups and cardio are excluded.{unmappedExercises.length ? ` Unmapped: ${unmappedExercises.join(", ")}.` : ""}
      </p>
    </details>
    {onSaveMuscleMapping && (
      <MuscleMappingDialog
        exerciseName={mappingExercise}
        state={state}
        onClose={() => setMappingExercise(null)}
        onSave={(name, target) => {
          onSaveMuscleMapping(name, target);
          setMappingExercise(null);
        }}
      />
    )}
  </section>;
}

function StrengthProfileCard({ state, today, currentBodyweight }: { state: TrainingState; today: string; currentBodyweight: number | null }) {
  const unit = state.settings.defaultUnit;
  const [windowMode, setWindowMode] = useState<"42d" | "all">("42d");
  const [compareLimit, setCompareLimit] = useState(12);
  const lifts = useMemo(
    () => strengthProfile(state, unit, windowMode === "all" ? 36500 : 42, today),
    [state, unit, windowMode, today],
  );
  const allRecords = useMemo(
    () => [...strengthRecords(state, unit, windowMode === "42d" ? localDateDaysEarlier(41, today) : undefined).entries()].sort((a, b) => b[1].e1rm - a[1].e1rm),
    [state, unit, windowMode, today],
  );
  const order = ["Bench press", "Squat", "Deadlift", "Overhead press", "Pull-ups"] as const;
  const comparisons = strengthComparisons.map((item) => {
    const result = lifts.get(item.lift);
    const anchor = lifts.get(item.anchor);
    const ratio = result && anchor ? result.value / anchor.value : null;
    return { ...item, ratio, missing: !result ? item.lift : !anchor ? item.anchor : null };
  });
  return <section className="progress-panel">
    <div className="progress-heading">
      <div>
        <p className="eyebrow">{windowMode === "42d" ? "Last 42 days" : "All history"}</p>
        <h2>Best lifts</h2>
      </div>
      <div className="range-switch" role="group" aria-label="Best lifts range">
        <button type="button" aria-pressed={windowMode === "42d"} className={windowMode === "42d" ? "active" : ""} onClick={() => setWindowMode("42d")}>42d</button>
        <button type="button" aria-pressed={windowMode === "all"} className={windowMode === "all" ? "active" : ""} onClick={() => setWindowMode("all")}>All</button>
      </div>
    </div>
    <div className="grid gap-2 sm:grid-cols-2">{order.some(lift => lifts.get(lift)) ? order.map((lift) => {
      const result = lifts.get(lift);
      const bwRatio = result && currentBodyweight && lift !== "Pull-ups" ? ` · ${(result.value / currentBodyweight).toFixed(2)}× BW` : "";
      return <div key={lift} className={`flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[.025] px-3 ${result ? "pt-2.5 pb-4" : "py-2.5"}`}><span className="text-sm text-white/75">{lift}</span><span className="text-right text-sm font-bold">{result ? <>{result.display}<small className="strength-result-note">{formatDate(result.date)}{lift !== "Pull-ups" ? ` · ~${Math.round(result.value)} ${unit} est.${bwRatio}` : ""}</small></> : <span className="font-normal text-white/60">No result</span>}</span></div>;
    }) : <p className="text-sm text-white/60 sm:col-span-2">Completed bench, squat, deadlift, press, and pull-up sets appear here.</p>}</div>
    <div className="mt-3 space-y-1.5">{comparisons.map((item) => {
      const missing = item.missing?.toLowerCase() ?? "";
      const article = /^[aeiou]/.test(missing) ? "an" : "a";
      return <p key={item.label} className="text-sm text-white/70"><strong className="text-white/90">{item.label}:</strong> {item.ratio === null ? `Need ${article} ${missing} result.` : `${item.ratio.toFixed(2)}× · ${item.ratio < item.guide * .9 ? "below guide" : item.ratio < item.guide ? "near guide" : "in guide"}`}</p>;
    })}</div>
    {allRecords.length > 0 && (
      <details className="coverage-method mt-3">
        <summary><span>All lifts ({allRecords.length})</span><ChevronDown aria-hidden="true" className="size-4 shrink-0 opacity-60" /></summary>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {allRecords.map(([name, record]) => (
            <div key={name} className="record-card">
              <div><p>{name}</p><small>{currentBodyweight ? `${(record.e1rm / currentBodyweight).toFixed(2)}× BW` : "Best unambiguous set"}</small></div>
              <strong>{record.display}</strong>
              <span>~{Math.round(record.e1rm)} {unit} est.</span>
            </div>
          ))}
        </div>
      </details>
    )}
    {(() => {
      const comps = exerciseComparisons(state, unit, today);
      if (!comps.length) return null;
      return (
        <details className="coverage-method mt-2" data-v156="exercise-comparison">
          <summary><span>Exercise comparison ({comps.length})</span><ChevronDown aria-hidden="true" className="size-4 shrink-0 opacity-60" /></summary>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {comps.slice(0, compareLimit).map((item) => (
              <div key={item.key} className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-3">
                <div className="flex items-center justify-between gap-2">
                  <strong className="min-w-0 text-sm break-words text-white">{item.name}</strong>
                  <span className="shrink-0 rounded-full border border-white/12 px-2 py-0.5 text-[10px] font-bold text-white/70">{item.familyLabel}</span>
                </div>
                <div className={`mt-2 grid gap-2 text-xs break-words ${item.previous ? "grid-cols-3" : "grid-cols-2"}`}>
                  {item.previous && (
                    <div><span className="block text-white/50">Previous ({formatDate(item.previous.date)})</span><strong className="text-white/85">{item.previous.display}</strong></div>
                  )}
                  <div><span className="block text-white/50">Latest ({formatDate(item.latest.date)})</span><strong className="text-white">{item.latest.display}</strong></div>
                  <div><span className="block text-white/50">Best ({formatDate(item.best.date)})</span><strong className="text-[var(--lime)]">{item.best.display}</strong></div>
                </div>
                {item.trendLabel && <p className="mt-1.5 text-[11px] font-semibold text-white/65">{item.trendLabel.replace(/\d{4}-\d{2}-\d{2}/g, formatDate)}</p>}
              </div>
            ))}
          </div>
          {comps.length > compareLimit && <Button type="button" variant="outline" size="sm" onClick={() => setCompareLimit(comps.length)} className="mt-2 min-h-11 border-white/10 text-white">Show all {comps.length} exercises</Button>}
        </details>
      );
    })()}
    <details className="coverage-method mt-2"><summary><span>How estimates work</span><ChevronDown aria-hidden="true" className="size-4 shrink-0 opacity-60" /></summary><p>Epley est. 1RM from completed 1–10 rep barbell sets (warm-ups excluded). Guides: squat ~1.25× bench, deadlift ~1.10× squat, press ~0.55× bench.</p></details>
  </section>;
}

export function WeeklyComparisonCard({ state, today }: { state: TrainingState; today: string }) {
  const summary = useMemo(() => weeklyProgressSummary(state, today), [state, today]);
  const formatDelta = (delta: number, suffix = "") => {
    if (delta === 0) return "same as last week so far";
    return `${delta > 0 ? "+" : ""}${delta}${suffix} vs last week so far`;
  };
  return (
    <section className="progress-panel" data-v156="weekly-comparison" aria-label="This week summary">
      <div className="progress-heading">
        <div>
          <p className="eyebrow">This week (Mon–Sun)</p>
          <h2>{formatDate(summary.current.start)} – {formatDate(summary.current.end)}</h2>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 tabular-nums">
        <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
          <span className="block text-[11px] font-bold uppercase text-white/55">Days trained</span>
          <strong className="text-base font-black text-white">{summary.current.daysTrained}/7</strong>
          <small className="block text-[11px] text-white/55">{formatDelta(summary.deltas.daysTrained)}</small>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
          <span className="block text-[11px] font-bold uppercase text-white/55">Sessions</span>
          <strong className="text-base font-black text-white">{summary.current.sessions}</strong>
          <small className="block text-[11px] text-white/55">{formatDelta(summary.deltas.sessions)}</small>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
          <span className="block text-[11px] font-bold uppercase text-white/55">Run distance</span>
          <strong className="text-base font-black text-white">{summary.current.runKm} km</strong>
          <small className="block text-[11px] text-white/55">{formatDelta(summary.deltas.runKm, " km")}</small>
        </div>
        <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5">
          <span className="block text-[11px] font-bold uppercase text-white/55">Strength sets</span>
          <strong className="text-base font-black text-white">{summary.current.strengthSets}</strong>
          <small className="block text-[11px] text-white/55">{formatDelta(summary.deltas.strengthSets)}</small>
        </div>
      </div>
      {(summary.current.soccerMin > 0 || summary.previous.soccerMin > 0) && (
        <div className="mt-2 flex items-center justify-between rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-xs tabular-nums">
          <span className="font-bold text-white/70">Soccer</span>
          <span className="font-bold text-white">{summary.current.soccerMin} min <small className="font-normal text-white/55">({formatDelta(summary.deltas.soccerMin, " min")})</small></span>
        </div>
      )}
    </section>
  );
}

export function ActivityBreakdown({ state }: { state: TrainingState }) {
  const signals = weeklyTrainingSignals(state);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setDate(day.getDate() - 6 + index);
    return { date: localDate(day), label: new Intl.DateTimeFormat(undefined, { weekday: "narrow" }).format(day) };
  });
  const icons = { strength: BarChart3, run: Footprints, ruck: Backpack, water_polo: Waves, circuit: RotateCcw, hyrox: Activity };
  const colors = { strength: "var(--lime)", run: "#7cbad9", ruck: "#bdd879", water_polo: "#6bcbd0", circuit: "#d0a9d9", hyrox: "#ffba66" };
  const cards = weeklyCards(state).map(card => ({ ...card, icon: icons[card.id as keyof typeof icons] ?? Activity, color: colors[card.id as keyof typeof colors] ?? "var(--lime)" }));
  const visibleCards = cards.filter(card => !card.empty);
  const loggedLabels = visibleCards.length === 0 && cards.length > 0 ? weeklyLoggedLabels(state) : [];
  const bodyweightOnlyWithStrengthOn =
    loggedLabels.length === 1
    && loggedLabels[0] === "Bodyweight strength"
    && cards.some((card) => card.id === "strength");
  const emptyMessage = !cards.length
    ? "No cards selected. Use Modify Progress below to choose what to show."
    : bodyweightOnlyWithStrengthOn
      ? "You logged bodyweight strength in the last 7 days. The Strength card tracks loaded sets only."
      : loggedLabels.length > 0
        ? `You trained in the last 7 days. No results match your selected cards (${loggedLabels.join(", ")}). Use Modify Progress below to turn matching cards on.`
        : "Nothing in the last 7 days yet. Finish a workout and the cards you pick with Modify Progress will show up here. The strength card counts loaded sets only, so bodyweight-only work stays off it.";
  return <section className="progress-panel activity-breakdown"><div className="progress-heading"><h2>Last 7 days</h2></div>{visibleCards.length ? <div className="activity-cards">{visibleCards.map((card) => <div key={card.title} className="activity-summary-card" style={{ "--activity-color": card.color } as React.CSSProperties}><div className="activity-summary-icon"><card.icon size={18} /></div><div className="activity-summary-text"><span>{card.title}</span><strong>{card.value}</strong><small>{card.detail}</small></div><div className="activity-week" role="group" aria-label={`${card.title} logged on ${card.dates.length} day${card.dates.length === 1 ? "" : "s"}`}>{days.map((day) => <span key={day.date} title={day.date} className={card.dates.includes(day.date) ? "logged" : ""}>{day.label}</span>)}</div></div>)}</div> : <p className="text-sm text-white/60">{emptyMessage}</p>}{visibleCards.length > 0 && signals.overlap && <p className="weekly-overlap">Hard run or ruck and lower-body lifting logged within a day of each other.</p>}</section>;
}

export type ProgressTabId = "all" | "weekly" | "strength" | "body" | "calendar";

export function progressTabAllowsSection(tab: ProgressTabId, section: ProgressSection): boolean {
  if (tab === "all") return true;
  if (tab === "weekly") return section === "weekly" || section === "monthly";
  if (tab === "strength") return section === "coverage" || section === "balance" || section === "trends" || section === "benchmarks";
  if (tab === "body") return section === "bodyweight" || section === "waist";
  if (tab === "calendar") return section === "calendar" || section === "activities";
  return true;
}

export function hasVisibleSectionsForProgressTab(
  visibleSections: readonly ProgressSection[],
  tab: ProgressTabId,
): boolean {
  return PROGRESS_SECTION_OPTIONS.some((option) => visibleSections.includes(option.id) && progressTabAllowsSection(tab, option.id));
}

/** One tab stop per line; arrow keys, Home and End move along its points. */
function focusChartPoint(event: React.KeyboardEvent<SVGCircleElement>) {
  const points = [...(event.currentTarget.parentElement?.parentElement?.querySelectorAll<SVGCircleElement>('circle[role="button"]') ?? [])];
  const index = points.indexOf(event.currentTarget);
  const next = event.key === "ArrowLeft" ? index - 1 : event.key === "ArrowRight" ? index + 1 : event.key === "Home" ? 0 : event.key === "End" ? points.length - 1 : null;
  if (next === null) return;
  event.preventDefault();
  points[next]?.focus();
}

export function ProgressView({ demoActive = false, committing = false, activeWorkoutId = null, initialTab = "all", onResumeActive, onOpenPlanOnToday, onStartWorkoutOnDate, onPlanWorkoutOnDate, onUpdateSettings, onSaveMuscleMapping, state, onLogBodyweight, onDeleteBodyweight, onSaveWaist, onChangeActivityType, onOpenWorkoutInHistory, bodyweightPromptOpen = false, onBodyweightPromptChange, calendarRequest = 0, onCalendarOpened }: { demoActive?: boolean; committing?: boolean; activeWorkoutId?: string | null; initialTab?: ProgressTabId; onResumeActive?: (id?: string) => void; onOpenPlanOnToday?: (id: string) => void; onStartWorkoutOnDate?: (date: string) => void; onPlanWorkoutOnDate?: (date: string) => void; onUpdateSettings: UpdateSettings; onSaveMuscleMapping?: (name: string, target: { primary: MuscleGroup[]; secondary: MuscleGroup[] } | null) => void; state: TrainingState; calendarRequest?: number; onCalendarOpened?: () => void; bodyweightPromptOpen?: boolean; onBodyweightPromptChange?: (open: boolean) => void; onSaveWaist: (entry: import("../domain/training-types").WaistEntry, replaceId?: string) => void; onLogBodyweight: (weight: number, unit: Unit, date: string, editingId?: string) => void; onDeleteBodyweight?: (entry: BodyweightEntry) => void; onChangeActivityType: (workoutId: string, activityId: string, type: CardioEntry["activityType"]) => void; onOpenWorkoutInHistory?: (id: string) => void }) {
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [calendarForced, setCalendarForced] = useState(false);
  const visible = state.settings.progressSections ?? DEFAULT_PROGRESS_SECTIONS;
  const show = (section: ProgressSection) => visible.includes(section);
  const today = useLocalDay();
  const [progressTab, setProgressTab] = useState<ProgressTabId>(initialTab);
  const tabAllows = (section: ProgressSection) => progressTabAllowsSection(progressTab, section);
  const showSection = (section: ProgressSection) => show(section) && tabAllows(section);
  const tabHasVisibleSections = hasVisibleSectionsForProgressTab(visible, progressTab);
  const bwTrend = useMemo(
    () => bodyweightTrendSeries(state.bodyweightEntries.filter((entry) => entry.date <= today), state.settings.defaultUnit),
    [state.bodyweightEntries, state.settings.defaultUnit, today],
  );

  const trendSeries = useMemo(
    () => buildExerciseTrends(state, today),
    // Narrowed to workout/unit/alias changes so bodyweight/waist/settings edits do not rescan full history.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.workouts, state.settings.defaultUnit, state.exerciseAliases, today],
  );

  const bench = trendSeries.find((series) => series.name.toLowerCase() === "barbell bench press")
    ?? trendSeries.find((series) => series.name.toLowerCase().includes("bench press"))
    ?? trendSeries[0];
  const [selectedExercises, setSelectedExercises] = useState<string[]>([]);
  const [range, setRange] = useState<"30" | "90" | "180" | "all">("90");
  const [showBodyweight, setShowBodyweight] = useState(false);
  const [compactChart, setCompactChart] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const update = () => setCompactChart(media.matches);
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const [bodyweightOpen, setBodyweightOpen] = useState(false);
  const [editingBodyweightId, setEditingBodyweightId] = useState<string | null>(null);
  const [bodyweightValue, setBodyweightValue] = useState("");
  const [bodyweightUnit, setBodyweightUnit] = useState<Unit>(state.settings.defaultUnit);
  const [bodyweightDate, setBodyweightDate] = useState(localDate());
  const [bodyweightHistoryLimit, setBodyweightHistoryLimit] = useState(15);
  const [activePoint, setActivePoint] = useState<{ exercise: string; point: TrendPoint } | null>(null);
  const [exerciseHistoryOpen, setExerciseHistoryOpen] = useState(false);
  const [exerciseHistoryLimit, setExerciseHistoryLimit] = useState(30);
  useEffect(() => { setExerciseHistoryLimit(30); }, [exerciseHistoryOpen, selectedExercises]);
  const progressPreferencesLoaded = useRef(false);
  const prevDemoActiveRef = useRef(demoActive);
  const skipNextPrefsSaveRef = useRef(false);
  const calendarRequestRef = useRef(calendarRequest);
  calendarRequestRef.current = calendarRequest;
  useEffect(() => {
    const exitedDemo = prevDemoActiveRef.current && !demoActive;
    prevDemoActiveRef.current = demoActive;
    if (exitedDemo) {
      progressPreferencesLoaded.current = false;
    }
    let loadedExercises: string[] | null = null;
    if (!progressPreferencesLoaded.current && !demoActive) {
      skipNextPrefsSaveRef.current = true;
      try {
        const saved = JSON.parse(localStorage.getItem("coach-loop-progress") ?? "null") as { exercises?: string[]; range?: "30" | "90" | "180" | "all"; tab?: ProgressTabId } | null;
        loadedExercises = saved?.exercises?.map((key) => trendSeries.find((series) => series.key === key || series.name === key)?.key ?? "").filter(Boolean).slice(0, 3) ?? null;
        if (saved?.range && ["30", "90", "180", "all"].includes(saved.range)) setRange(saved.range);
        if (!calendarRequestRef.current && saved?.tab && ["all", "weekly", "strength", "body", "calendar"].includes(saved.tab)) setProgressTab(saved.tab);
      } catch { /* Optional preferences never block logging. */ }
      progressPreferencesLoaded.current = true;
    }
    setSelectedExercises((current) => {
      const valid = exitedDemo ? [] : current.map((key) => trendSeries.find((series) => series.key === key || series.name === key)?.key ?? "").filter(Boolean);
      if (valid.length && !exitedDemo) return valid.slice(0, 3);
      if (loadedExercises?.length) return loadedExercises;
      return bench ? [bench.key] : [];
    });
  }, [bench, trendSeries, demoActive]);
  useEffect(() => {
    if (!progressPreferencesLoaded.current || demoActive) return;
    if (skipNextPrefsSaveRef.current) {
      skipNextPrefsSaveRef.current = false;
      return;
    }
    try { localStorage.setItem("coach-loop-progress", JSON.stringify({ exercises: selectedExercises, range, tab: progressTab })); } catch { /* Optional preferences never block logging. */ }
  }, [selectedExercises, range, progressTab, demoActive]);

  const selectedSeries = selectedExercises.map((key) => trendSeries.find((series) => series.key === key)).filter((series): series is TrendSeries => Boolean(series));
  const selectedKey = selectedExercises[0];
  const exerciseHistory = useMemo(() => exerciseHistoryOpen && selectedKey ? exerciseHistoryFor(state, selectedKey) : [], [state, selectedKey, exerciseHistoryOpen]);
  const cutoff = range === "all" ? null : localDateDaysEarlier(Number(range) - 1, today);
  const visibleSeries = selectedSeries.map((series) => ({ ...series, points: series.points.filter((point) => !cutoff || point.date >= cutoff) }));
  const visiblePoints = visibleSeries.flatMap((series) => series.points);
  const bodyweightPoints = state.bodyweightEntries
    .filter((entry) => entry.date <= today && (!cutoff || entry.date >= cutoff))
    .map((entry) => ({ ...entry, value: convertWeight(entry.weight, entry.unit, state.settings.defaultUnit) }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt.localeCompare(b.updatedAt));
  const metric = selectedSeries[0]?.metric ?? "e1rm";
  const chartDates = [...visiblePoints, ...(showBodyweight ? bodyweightPoints : [])].map((point) => new Date(`${point.date}T12:00:00`).getTime());
  const minDate = chartDates.length ? Math.min(...chartDates) : 0;
  const maxDateRaw = chartDates.length ? Math.max(...chartDates) : 1;
  const maxDate = maxDateRaw === minDate ? minDate + 86400000 : maxDateRaw;
  const rawMinValue = visiblePoints.length ? Math.min(...visiblePoints.map((point) => point.value)) : 0;
  const rawMaxValue = visiblePoints.length ? Math.max(...visiblePoints.map((point) => point.value)) : 1;
  const valuePad = Math.max((rawMaxValue - rawMinValue) * 0.12, metric === "reps" ? 1 : 2.5);
  const tentativeMin = Math.max(0, rawMinValue - valuePad);
  const tentativeMax = rawMaxValue + valuePad;
  const minValue = Math.floor(tentativeMin);
  const maxValue = minValue + Math.max(4, Math.ceil((tentativeMax - minValue) / 4) * 4);
  const chart = { width: compactChart ? 360 : 760, height: compactChart ? 260 : 300, left: compactChart ? 40 : 58, right: showBodyweight && bodyweightPoints.length ? compactChart ? 42 : 58 : 18, top: 18, bottom: 42 };
  const pointX = (date: string) => chart.left + ((new Date(`${date}T12:00:00`).getTime() - minDate) / (maxDate - minDate)) * (chart.width - chart.left - chart.right);
  const pointY = (value: number) => chart.top + (1 - (value - minValue) / Math.max(1, maxValue - minValue)) * (chart.height - chart.top - chart.bottom);
  const bodyMin = bodyweightPoints.length ? Math.min(...bodyweightPoints.map((point) => point.value)) : 0;
  const bodyMaxRaw = bodyweightPoints.length ? Math.max(...bodyweightPoints.map((point) => point.value)) : 1;
  const bodyPad = Math.max((bodyMaxRaw - bodyMin) * 0.12, 1);
  const tentativeBodyFloor = Math.max(0, bodyMin - bodyPad);
  const tentativeBodyMax = bodyMaxRaw + bodyPad;
  const bodyFloor = Math.floor(tentativeBodyFloor);
  const bodyMax = bodyFloor + Math.max(4, Math.ceil((tentativeBodyMax - bodyFloor) / 4) * 4);
  const bodyY = (value: number) => chart.top + (1 - (value - bodyFloor) / Math.max(1, bodyMax - bodyFloor)) * (chart.height - chart.top - chart.bottom);
  const latestBodyweight = [...state.bodyweightEntries].filter((entry) => entry.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0];
  const currentBodyweight = latestBodyweight ? convertWeight(latestBodyweight.weight, latestBodyweight.unit, state.settings.defaultUnit) : null;
  const priorMonthWeight = [...state.bodyweightEntries].filter((entry) => entry.date >= localDateDaysEarlier(29, today) && entry.date <= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const monthWeightDelta = priorMonthWeight && latestBodyweight && priorMonthWeight.id !== latestBodyweight.id ? currentBodyweight! - convertWeight(priorMonthWeight.weight, priorMonthWeight.unit, state.settings.defaultUnit) : null;
  const latestWaist = [...(state.waistEntries ?? [])].filter((entry) => !entry.deletedAt && entry.date <= today).sort((a, b) => b.date.localeCompare(a.date))[0];
  const openBodyweightDialog = (initialDate?: string) => {
    setEditingBodyweightId(null);
    setBodyweightDate(initialDate ?? today);
    setBodyweightUnit(state.settings.defaultUnit);
    setBodyweightValue(latestBodyweight ? String(Number(convertWeight(latestBodyweight.weight, latestBodyweight.unit, state.settings.defaultUnit).toFixed(1))) : "");
    setBodyweightOpen(true);
  };
  const openEditBodyweight = (entry: BodyweightEntry) => {
    setEditingBodyweightId(entry.id);
    setBodyweightDate(entry.date);
    setBodyweightUnit(entry.unit);
    setBodyweightValue(String(entry.weight));
    setBodyweightOpen(true);
  };
  const sortedBodyweights = useMemo(
    () => [...state.bodyweightEntries].filter((entry) => entry.date <= today).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)),
    [state.bodyweightEntries, today],
  );
  const prevPromptOpen = useRef(false);
  const latestBodyweightRef = useRef(latestBodyweight);
  latestBodyweightRef.current = latestBodyweight;
  useEffect(() => {
    if (bodyweightPromptOpen && !prevPromptOpen.current) {
      setEditingBodyweightId(null);
      setBodyweightDate(today); setBodyweightUnit(state.settings.defaultUnit);
      setBodyweightValue(latestBodyweightRef.current ? String(Number(convertWeight(latestBodyweightRef.current.weight, latestBodyweightRef.current.unit, state.settings.defaultUnit).toFixed(1))) : "");
      setBodyweightOpen(true);
    }
    prevPromptOpen.current = bodyweightPromptOpen;
  }, [bodyweightPromptOpen, state.settings.defaultUnit, today]);
  const closeBodyweightDialog = () => { setBodyweightOpen(false); setEditingBodyweightId(null); onBodyweightPromptChange?.(false); };

  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const calendarRef = useRef<HTMLDetailsElement>(null);
  const calendarPanelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    setCalendarForced(false);
  }, [state.settings.progressSections]);
  useEffect(() => {
    if (progressTab === "calendar" && calendarRef.current) {
      calendarRef.current.open = true;
    }
  }, [progressTab]);
  useEffect(() => {
    if (calendarRequest) {
      setCalendarForced(true);
      setProgressTab((prev) => (prev === "all" || prev === "calendar" ? prev : "calendar"));
    }
    const scrollTarget = calendarRef.current ?? calendarPanelRef.current;
    if (!calendarRequest || !scrollTarget) return;
    setCalendarMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    if (calendarRef.current) calendarRef.current.open = true;
    const frame = requestAnimationFrame(() => {
      (calendarRef.current ?? calendarPanelRef.current)?.scrollIntoView({ block: "start", behavior: "instant" });
      onCalendarOpened?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [calendarRequest, onCalendarOpened, calendarForced, progressTab]);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const firstOffset = (calendarMonth.getDay() + 6) % 7;
  const calendarStart = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1 - firstOffset);
  const calendarDays = Array.from({ length: 42 }, (_, index) => { const day = new Date(calendarStart); day.setDate(day.getDate() + index); return day; });
  const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const activityWorkouts = state.workouts.filter((workout) => workout.status === "completed" || workout.status === "skipped" || workout.status === "active" || (workout.status === "planned" && !workout.isTemplate));
  const selectedDayWorkouts = selectedDate ? activityWorkouts.filter((workout) => workout.date === selectedDate) : [];
  const jumpToCalendarToday = () => {
    const now = new Date();
    setCalendarMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(today);
  };

  return (
    <div className="page-stack">
      <section className="topline"><h1>Progress</h1></section>
      <div
        className="progress-subtabs"
        role="tablist"
        aria-label="Progress sections"
        onKeyDown={(event) => {
          const tabs = ["all", "weekly", "strength", "body", "calendar"] as const;
          const idx = tabs.indexOf(progressTab);
          let nextIdx: number | null = null;
          if (event.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
          else if (event.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
          else if (event.key === "Home") nextIdx = 0;
          else if (event.key === "End") nextIdx = tabs.length - 1;
          if (nextIdx !== null) {
            event.preventDefault();
            const nextKey = tabs[nextIdx];
            setProgressTab(nextKey);
            document.getElementById(`progress-tab-${nextKey}`)?.focus();
          }
        }}
      >
        {([["all", "All"], ["weekly", "Weekly"], ["strength", "Strength"], ["body", "Body"], ["calendar", "Calendar"]] as const).map(([key, label]) => (
          <button key={key} id={`progress-tab-${key}`} type="button" role="tab" tabIndex={progressTab === key ? 0 : -1} aria-selected={progressTab === key} aria-controls="progress-tabpanel" className={progressTab === key ? "active" : ""} onClick={() => setProgressTab(key)}>{label}</button>
        ))}
      </div>
      <div id="progress-tabpanel" role="tabpanel" aria-labelledby={`progress-tab-${progressTab}`} className="space-y-4">
      {showSection("weekly") && (
        <>
          <WeeklyComparisonCard state={state} today={today} />
          <ActivityBreakdown state={state} />
        </>
      )}
      {showSection("coverage") && <StrengthCoverageCard state={state} today={today} onSaveMuscleMapping={onSaveMuscleMapping} />}
      {showSection("balance") && <StrengthProfileCard state={state} today={today} currentBodyweight={currentBodyweight} />}
      {showSection("bodyweight") && <section className="progress-panel">
        <div className="bodyweight-quicklog"><div><p className="eyebrow">Bodyweight</p><h2>{latestBodyweight ? `${latestBodyweight.weight} ${latestBodyweight.unit}` : "No bodyweight logged"}</h2><p className="mt-1 text-sm text-white/60">{latestBodyweight ? `Last logged ${dateLabel(latestBodyweight.date)}` : "Log when it suits you."}</p></div><Button type="button" onClick={() => openBodyweightDialog()} aria-label="Log bodyweight" className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Scale /> Log</Button></div>
        {(monthWeightDelta !== null || latestWaist || bwTrend.latestEma !== null) && (
          <p className="body-composition-line">
            {bwTrend.latestEma !== null ? `7d trend ${bwTrend.latestEma} ${state.settings.defaultUnit}${bwTrend.delta7d !== null && bwTrend.delta7d !== 0 ? ` (${bwTrend.delta7d > 0 ? "+" : ""}${bwTrend.delta7d})` : ""}` : ""}
            {bwTrend.latestEma !== null && (monthWeightDelta !== null || latestWaist) ? " · " : ""}
            {monthWeightDelta !== null ? `${monthWeightDelta > 0 ? "+" : ""}${Number(monthWeightDelta.toFixed(1))} ${state.settings.defaultUnit} across logged dates (last 30d)` : ""}
            {monthWeightDelta !== null && latestWaist ? " · " : ""}
            {latestWaist ? `Waist ${Number(latestWaist.cm.toFixed(1))} cm (${dateLabel(latestWaist.date)})` : ""}
          </p>
        )}
        {bwTrend.points.length >= 2 && (() => {
          const pts = bwTrend.points.slice(-14);
          const vals = pts.flatMap((p) => [p.raw, p.ema]);
          const min = Math.min(...vals);
          const max = Math.max(...vals);
          const span = Math.max(0.5, max - min);
          const w = 240;
          const h = 44;
          const px = (i: number) => 6 + (i / Math.max(1, pts.length - 1)) * (w - 12);
          const py = (v: number) => h - 6 - ((v - min) / span) * (h - 12);
          const rawPath = pts.map((p, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(p.raw).toFixed(1)}`).join(" ");
          const emaPath = pts.map((p, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(p.ema).toFixed(1)}`).join(" ");
          return (
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-white/8 bg-black/20 px-3 py-2">
              <svg viewBox={`0 0 ${w} ${h}`} className="h-11 w-36 shrink-0" aria-label="Bodyweight 7-day EMA trend">
                <path d={rawPath} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" strokeLinejoin="round" />
                <path d={emaPath} fill="none" stroke="var(--lime)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <div className="min-w-0">
                {bwTrend.latestEma !== null && (
                  <p className="text-sm font-black tabular-nums text-[var(--lime)]">
                    {bwTrend.latestEma} {state.settings.defaultUnit}
                    {bwTrend.delta7d !== null && bwTrend.delta7d !== 0 && (
                      <span className="ml-1.5 text-xs font-bold text-white/65">
                        ({bwTrend.delta7d > 0 ? "+" : ""}{bwTrend.delta7d})
                      </span>
                    )}
                  </p>
                )}
                <span className="text-[11px] text-white/55">7-day smoothed trend</span>
              </div>
            </div>
          );
        })()}
        {sortedBodyweights.length > 0 && (
          <details className="bodyweight-history">
            <summary>
              <strong>Bodyweight history</strong>
              <span>{sortedBodyweights.length} {sortedBodyweights.length === 1 ? "entry" : "entries"}</span>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-white/55" />
            </summary>
            <div className="bodyweight-history-list">
              {sortedBodyweights.slice(0, bodyweightHistoryLimit).map((entry, index) => {
                const prior = sortedBodyweights[index + 1];
                const priorConverted = prior ? convertWeight(prior.weight, prior.unit, entry.unit) : null;
                const delta = priorConverted !== null ? Number((entry.weight - priorConverted).toFixed(1)) : null;
                return (
                  <div key={entry.id} className="bodyweight-history-row">
                    <div className="bodyweight-history-meta">
                      <strong>{entry.weight} {entry.unit}</strong>
                      <span>{formatDate(entry.date)}</span>
                      {delta !== null && <small>{delta > 0 ? `+${delta}` : delta} {entry.unit}</small>}
                    </div>
                    <div className="bodyweight-history-actions">
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Edit bodyweight for ${entry.date}`} onClick={() => openEditBodyweight(entry)} className="min-h-11 min-w-11 text-white/75 hover:bg-white/8 hover:text-white"><Pencil className="size-4" /></Button>
                      {onDeleteBodyweight && <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove bodyweight for ${entry.date}`} onClick={() => onDeleteBodyweight(entry)} className="min-h-11 min-w-11 text-white/70 hover:bg-destructive/15 hover:text-[var(--destructive-text)]"><Trash2 className="size-4" /></Button>}
                    </div>
                  </div>
                );
              })}
              {sortedBodyweights.length > bodyweightHistoryLimit && (
                <Button type="button" variant="outline" size="sm" onClick={() => setBodyweightHistoryLimit(sortedBodyweights.length)} className="mt-1 border-white/10 text-white">
                  Show all {sortedBodyweights.length} entries
                </Button>
              )}
            </div>
          </details>
        )}
      </section>}
      {showSection("trends") && <section className="progress-panel exercise-trend-panel">
        <div className="progress-heading"><div><p className="eyebrow">Exercise trend</p><h2>{metric === "e1rm" ? `Recent estimated strength (${state.settings.defaultUnit})` : metric === "load" ? `Best load (${state.settings.defaultUnit})` : "Best completed reps"}</h2>{metric === "e1rm" && <p className="mt-1 text-xs text-white/60">Best valid top set in the last {RECENT_STRENGTH_WINDOW_DAYS} days—easy work cannot lower it.</p>}</div><div className="range-switch" role="group" aria-label="Date range">{(["30", "90", "180", "all"] as const).map((value) => <button key={value} type="button" aria-pressed={range === value} className={range === value ? "active" : ""} onClick={() => setRange(value)}>{value === "180" ? "6M" : value === "all" ? "All" : `${value}D`}</button>)}</div></div>
        {trendSeries.length ? (
          <>
            <div className="trend-controls">
              <NativeSelect value="" aria-label="Add exercise to chart" onChange={(event) => { const key = event.target.value; if (key && !selectedExercises.includes(key) && selectedExercises.length < 3) { setSelectedExercises([...selectedExercises, key]); setActivePoint(null); } }}>
                <NativeSelectOption value="">{selectedExercises.length >= 3 ? "Three selected" : "Add exercise…"}</NativeSelectOption>
                {trendSeries.filter((series) => !selectedExercises.includes(series.key) && (!selectedSeries[0] || series.metric === selectedSeries[0].metric)).map((series) => <NativeSelectOption key={series.key} value={series.key}>{series.name}</NativeSelectOption>)}
              </NativeSelect>
              <div className="trend-legend">{selectedSeries.map((series, index) => <button key={series.key} type="button" onClick={() => { setSelectedExercises(selectedExercises.filter((item) => item !== series.key)); setActivePoint(null); }} style={{ "--series-color": trendColors[index] } as React.CSSProperties} aria-label={`Remove ${series.name} from chart`}><i className="trend-series-dot" /><span className="trend-series-name" title={series.name}>{series.name}</span><X /></button>)}</div>
              {bodyweightPoints.length > 0 && <button type="button" aria-pressed={showBodyweight} onClick={() => setShowBodyweight((value) => !value)} className={showBodyweight ? "trend-bodyweight-toggle active" : "trend-bodyweight-toggle"}><i />Bodyweight</button>}
            </div>
            {visiblePoints.length ? (
              <>
                <div className="trend-chart" role="group" aria-label="Exercise progress chart">
                  <svg viewBox={`0 0 ${chart.width} ${chart.height}`} role="group" aria-label="Training progress chart">
                    {[0, 1, 2, 3, 4].map((step) => { const value = minValue + ((maxValue - minValue) * step) / 4; const y = pointY(value); return <g key={step}><line x1={chart.left} x2={chart.width - chart.right} y1={y} y2={y} className="trend-gridline" /><text x={chart.left - 10} y={y + 4} textAnchor="end" className="trend-axis-label">{Math.round(value)}</text></g>; })}
                    {visibleSeries.map((series, index) => {
                      const path = series.points.map((point, pointIndex) => `${pointIndex ? "L" : "M"}${pointX(point.date)},${pointY(point.value)}`).join(" ");
                      return <g key={series.key}><path d={path} fill="none" stroke={trendColors[index]} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />{series.points.map((point, pointIndex) => <g key={`${series.key}-${point.date}`} className="trend-point"><circle cx={pointX(point.date)} cy={pointY(point.value)} r="26" fill="transparent" role="button" tabIndex={pointIndex === series.points.length - 1 ? 0 : -1} aria-label={`${series.name}, ${dateLabel(point.date)}: ${point.setLabel}`} onClick={() => setActivePoint({ exercise: series.name, point })} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setActivePoint({ exercise: series.name, point }); } else focusChartPoint(event); }}><title>{`${series.name}, ${dateLabel(point.date)}: ${point.setLabel}`}</title></circle><circle cx={pointX(point.date)} cy={pointY(point.value)} r="6" fill={trendColors[index]} stroke="#10120f" strokeWidth="3" pointerEvents="none" /></g>)}</g>;
                    })}
                    {showBodyweight && bodyweightPoints.length > 0 && <><path d={bodyweightPoints.map((point, index) => `${index ? "L" : "M"}${pointX(point.date)},${bodyY(point.value)}`).join(" ")} fill="none" stroke="var(--series-body)" strokeWidth="2.5" strokeDasharray="7 6" strokeLinecap="round" />{bodyweightPoints.map((point) => <circle key={`bodyweight-${point.id}`} cx={pointX(point.date)} cy={bodyY(point.value)} r="4.5" fill="var(--series-body)" stroke="#10120f" strokeWidth="2" />)}{[0, 1, 2, 3, 4].map((step) => { const value = bodyFloor + ((bodyMax - bodyFloor) * step) / 4; const y = bodyY(value); return <text key={`body-axis-${step}`} x={chart.width - chart.right + 10} y={y + 4} className="trend-axis-label" fill="var(--series-body)">{Math.round(value)}</text>; })}</>}
                    <text x={chart.left} y={chart.height - 10} className="trend-axis-label">{dateLabel(localDate(new Date(minDate)))}</text>
                    <text x={chart.width - chart.right} y={chart.height - 10} textAnchor="end" className="trend-axis-label">{dateLabel(localDate(new Date(maxDateRaw)))}</text>
                  </svg>
                </div>
                <div className="trend-detail">{activePoint ? <><strong title={activePoint.exercise}>{activePoint.exercise}</strong><span>{dateLabel(activePoint.point.date)} · {activePoint.point.setLabel}{activePoint.point.effort ? ` · ${activePoint.point.effort}` : ""}</span></> : <span>{selectedSeries.length ? "Tap a point to see the recorded set." : "Choose an exercise above to inspect trends."}</span>}</div>
                {showBodyweight && bodyweightPoints.length > 0 && <p className="mt-2 text-xs text-amber-200/65">Dashed gold line: bodyweight · right-hand scale.</p>}
              </>
            ) : <div className="trend-empty">{selectedExercises.length ? "No completed sets in this range. Try All time." : "Choose an exercise to display."}</div>}
            {selectedSeries[0] && selectedSeries[0].points.length > 0 && <Button type="button" variant="outline" className="exercise-trend-history-button mt-2 border-white/10 bg-transparent text-white" aria-label={`View ${selectedSeries[0].name} history`} onClick={() => setExerciseHistoryOpen(true)}>View exercise history</Button>}
          </>
        ) : <EmptyPanel icon={BarChart3} title="Your chart starts with one completed set" text="Record actual reps and, for weighted exercises, weight. Bodyweight movements chart best reps instead." />}
      </section>}
      <Dialog open={exerciseHistoryOpen} onOpenChange={setExerciseHistoryOpen}><DialogContent className="max-h-[85dvh] min-w-0 overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-md"><DialogHeader><DialogTitle className="exercise-history-title">{selectedSeries[0]?.name ?? "Exercise"} history</DialogTitle><DialogDescription className="text-white/50">Completed sets from all recorded sessions, including labelled warm-ups. Planned and skipped work is excluded.</DialogDescription></DialogHeader><div className="space-y-3">{exerciseHistory.slice(0, exerciseHistoryLimit).map((entry) => <section key={entry.id} className="min-w-0 rounded-xl border border-white/10 bg-black/15 p-3"><p className="exercise-history-session text-xs text-white/55">{formatDate(entry.date)} · {entry.workoutName}</p><ul className="mt-2 space-y-1.5">{entry.sets.map((set, index) => <li key={index} className="break-words text-sm text-white/80">{set}</li>)}</ul></section>)}{exerciseHistory.length > exerciseHistoryLimit && <Button variant="outline" onClick={() => setExerciseHistoryLimit(limit => limit + 30)}>Show 30 more sessions</Button>}<p role="status" className="text-sm text-white/60">Showing {Math.min(exerciseHistoryLimit, exerciseHistory.length)} of {exerciseHistory.length} {exerciseHistory.length === 1 ? "session" : "sessions"}</p></div></DialogContent></Dialog>
      <Dialog open={bodyweightOpen} onOpenChange={(open) => { setBodyweightOpen(open); if (!open) { setEditingBodyweightId(null); onBodyweightPromptChange?.(false); } }}>
        <DialogContent className="border-white/10 bg-[#151713] text-white sm:max-w-md"><DialogHeader className="text-left"><DialogTitle>{editingBodyweightId ? "Edit bodyweight" : "Log bodyweight"}</DialogTitle><DialogDescription className="text-white/65">One optional measurement. Logging the same date updates that day’s entry.</DialogDescription></DialogHeader><div className="grid gap-4 py-2 sm:grid-cols-[1fr_110px]"><label className="field-label">Weight<Input value={bodyweightValue} onChange={(event) => setBodyweightValue(event.target.value)} inputMode="decimal" pattern="[0-9.]*" placeholder="e.g. 180" className="mt-2 border-white/10 bg-black/20" /></label><label className="field-label">Unit<NativeSelect value={bodyweightUnit} onChange={(event) => { const unit = event.target.value as Unit; const value = Number(bodyweightValue); if (bodyweightValue.trim() && Number.isFinite(value) && value > 0) setBodyweightValue(String(Number(convertWeight(value, bodyweightUnit, unit).toFixed(4)))); setBodyweightUnit(unit); }} className="mt-2 w-full border-white/10 bg-black/20 text-white"><NativeSelectOption value="lb">lb</NativeSelectOption><NativeSelectOption value="kg">kg</NativeSelectOption></NativeSelect></label><label className="field-label sm:col-span-2">Date<Input type="date" max={today} value={bodyweightDate} onChange={(event) => setBodyweightDate(event.target.value)} className="mt-2 border-white/10 bg-black/20" /></label></div><DialogFooter><Button variant="outline" onClick={closeBodyweightDialog} className="border-white/10 bg-transparent text-white">Cancel</Button><Button onClick={() => { const value = Number(bodyweightValue); if (!Number.isFinite(value) || value <= 0 || value > 1500) return toast.error("Enter a realistic bodyweight"); if (!validMeasurementDate(bodyweightDate) || bodyweightDate > today) return toast.error("Use a valid date that is not in the future"); onLogBodyweight(value, bodyweightUnit, bodyweightDate, editingBodyweightId ?? undefined); closeBodyweightDialog(); }} className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Save /> Save bodyweight</Button></DialogFooter></DialogContent>
      </Dialog>

      {showSection("benchmarks") && <details className="page-disclosure"><summary><span>Pinned benchmarks<small>Explicit results and re-test dates</small></span><ChevronDown /></summary><div className="feature-panel">{(state.benchmarks ?? []).some((item) => !item.deletedAt) ? (state.benchmarks ?? []).filter((item) => !item.deletedAt).map((item) => { const attempts = benchmarkAttempts(item); const previous = attempts.slice(1).find((entry) => entry.protocol === attempts[0]?.protocol); return <div key={item.id} className="benchmark-row"><strong>{item.name}</strong>{item.protocol && <p className="text-xs text-white/50">{item.protocol}</p>}<p>{attempts[0] ? `${attempts[0].result} · ${attempts[0].date}` : "No result yet"}{benchmarkDueDate(item) ? ` · re-test ${benchmarkDueDate(item)}` : ""}</p>{previous && <p className="text-xs text-white/50">Previous same protocol: {previous.result} · {formatDate(previous.date)}</p>}</div>; }) : <p className="text-sm text-white/60">No pinned benchmarks yet. Add one in Settings.</p>}<p className="text-xs text-white/60">Update results and intervals in Settings. Ordinary sessions are not counted as tests.</p></div></details>}

      {showSection("activities") && progressTab !== "calendar" && <ActivityHistory state={state} onChangeActivityType={onChangeActivityType} />}
      {showSection("waist") && <WaistTracking state={state} onSave={onSaveWaist} demoActive={demoActive} />}
      {showSection("monthly") && <MonthlyReview state={state} />}
      {(showSection("calendar") || progressTab === "calendar" || ((calendarForced || calendarRequest > 0) && progressTab === "all")) && (() => {
        const activeEvents = (state.scheduleContext?.events ?? []).filter((entry) => !entry.deletedAt);
        const activePhases = (state.scheduleContext?.phases ?? []).filter((phase) => !phase.deletedAt);
        const selectedDayEvents = selectedDate ? activeEvents.filter((entry) => entry.date === selectedDate) : [];
        const selectedDayPhases = selectedDate ? activePhases.filter((phase) => phase.start <= selectedDate && selectedDate <= phase.end) : [];
        const calendarPanel = <section ref={calendarPanelRef} className="progress-panel">
        <div className="progress-heading"><div><h2>{new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(calendarMonth)}</h2>{activityWorkouts.length === 0 && activeEvents.length === 0 && activePhases.length === 0 && <p className="mt-1 text-xs text-white/60">No sessions logged yet — tap any date to log.</p>}</div><div className="calendar-nav"><button type="button" className="calendar-today-btn" onClick={jumpToCalendarToday}>Today</button><button type="button" aria-label="Previous month" onClick={() => { setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)); setSelectedDate(null); }}><ChevronLeft /></button><button type="button" aria-label="Next month" onClick={() => { setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)); setSelectedDate(null); }}><ChevronRight /></button></div></div>
        <div className="calendar-legend"><span className="strength">Strength</span><span className="cardio">Cardio</span><span className="planned">Planned</span><span className="skipped">Skipped</span>{activeWorkoutId && <span className="active">Active</span>}{activeEvents.length > 0 && <span className="event">Event</span>}{activePhases.length > 0 && <span className="period">Period</span>}</div>
        <div className="activity-calendar">
          {['M','T','W','T','F','S','S'].map((label, index) => <span key={`${label}-${index}`} className="calendar-weekday">{label}</span>)}
          {calendarDays.map((day) => {
            const key = dayKey(day); const workouts = activityWorkouts.filter((workout) => workout.date === key);
            const dayEvents = activeEvents.filter((entry) => entry.date === key);
            const dayPhases = activePhases.filter((phase) => phase.start <= key && key <= phase.end);
            const markers = [
              ...workouts.flatMap((workout) => {
                if (workout.status === "skipped" || isWorkoutFullySkipped(workout)) return ["skipped"];
                if (workout.status === "planned") return ["planned"];
                if (workout.status === "active") return ["active"];
                const parts = [hasWorkingStrength(workout) ? "strength" : null, hasTrainingActivity(workout) ? "cardio" : null].filter(Boolean) as string[];
                return parts.length ? parts : [workout.exercises.length > 0 ? "strength" : "cardio"];
              }),
              ...dayEvents.map(() => "event"),
            ];
            const visibleMarkers = markers.length > 4 ? markers.slice(0, 3) : markers;
            const overflowMarkers = markers.length > 4 ? markers.length - 3 : 0;
            const ariaParts = [
              workouts.length ? workouts.map((w) => `${w.name}, ${w.status}`).join("; ") : "",
              dayEvents.map((e) => `Event: ${e.label}`).join("; "),
              dayPhases.map((p) => `Period: ${p.label}`).join("; "),
            ].filter(Boolean);
            return <button key={key} type="button" aria-label={`${dateLabel(key)}: ${ariaParts.length ? ariaParts.join("; ") : "No training recorded"}`} aria-pressed={selectedDate === key} className={`calendar-day ${day.getMonth() !== calendarMonth.getMonth() ? "outside" : ""} ${key === today ? "is-today" : ""} ${dayPhases.length > 0 ? "in-period" : ""} ${selectedDate === key ? "selected" : ""}`} onClick={() => setSelectedDate(key)}><span>{day.getDate()}</span><span className="calendar-markers">{visibleMarkers.map((marker, index) => <i key={`${marker}-${index}`} className={marker} />)}{overflowMarkers > 0 && <em className="calendar-marker-more">+{overflowMarkers}</em>}</span></button>;
          })}
        </div>
        {selectedDate && <div className="calendar-detail" aria-live="polite"><strong>{dateLabel(selectedDate)}{selectedDate === today ? " · Today" : ""}</strong>{selectedDayEvents.map((entry) => <span key={entry.id} className="min-w-0 break-words text-xs text-pink-300">Event · {entry.label}</span>)}{selectedDayPhases.map((phase) => <span key={phase.id} className="min-w-0 break-words text-xs text-white/65">Period · {phase.label} ({formatDate(phase.start)} – {formatDate(phase.end)})</span>)}{selectedDayWorkouts.length ? selectedDayWorkouts.map((workout) => {
          const isSkippedDay = workout.status === "skipped" || isWorkoutFullySkipped(workout);
          const subtitle = isSkippedDay
            ? ` · Skipped${workout.skipReason ? `: ${workout.skipReason}` : ""}`
            : workout.status === "planned"
              ? " · Planned"
              : workout.status === "active"
                ? " · In progress"
                : ` · ${summarizeWorkout(workout)}`;
          if (workout.status === "planned" && onOpenPlanOnToday) {
            return (
              <button key={workout.id} type="button" onClick={() => onOpenPlanOnToday(workout.id)} className="feature-session-link text-left">
                <span>{workout.name}{subtitle}</span>
                <span>Open plan</span>
              </button>
            );
          }
          if (workout.status === "active" && onResumeActive) {
            return (
              <button key={workout.id} type="button" onClick={() => onResumeActive(workout.id)} className="feature-session-link text-left">
                <span>{workout.name}{subtitle}</span>
                <span>Resume</span>
              </button>
            );
          }
          if ((workout.status === "completed" || workout.status === "skipped") && onOpenWorkoutInHistory) {
            return (
              <button key={workout.id} type="button" onClick={() => onOpenWorkoutInHistory(workout.id)} className="feature-session-link text-left">
                <span>{workout.name}{subtitle}</span>
                <span>View session</span>
              </button>
            );
          }
          return <span key={workout.id}>{workout.name}{subtitle}</span>;
        }) : (!selectedDayEvents.length && !selectedDayPhases.length ? <span>No activity recorded.</span> : null)}{selectedDate <= today && (
          <div className="calendar-day-actions">
            {onStartWorkoutOnDate && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={Boolean(activeWorkoutId) || committing}
                title={activeWorkoutId ? "Finish or discard the active workout first" : undefined}
                onClick={() => onStartWorkoutOnDate(selectedDate)}
                className="min-h-10 border-white/12 bg-black/20 text-xs text-white"
              >
                + Log workout
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openBodyweightDialog(selectedDate)}
              className="min-h-10 border-white/12 bg-black/20 text-xs text-white"
            >
              + Log bodyweight
            </Button>
          </div>
        )}
        {selectedDate > today && onPlanWorkoutOnDate && (
          <div className="calendar-day-actions">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={committing}
              onClick={() => onPlanWorkoutOnDate(selectedDate)}
              className="min-h-11 border-white/12 bg-black/20 text-xs text-white"
            >
              + Plan workout
            </Button>
          </div>
        )}</div>}
      </section>;
        return progressTab === "calendar"
          ? calendarPanel
          : <details ref={calendarRef} className="page-disclosure training-calendar-disclosure"><summary><span>Training calendar<small>Browse workouts, planned days, and log past dates</small></span><ChevronDown /></summary>{calendarPanel}</details>;
      })()}

      {showSection("activities") && progressTab === "calendar" && <ActivityHistory state={state} onChangeActivityType={onChangeActivityType} />}

      {!tabHasVisibleSections && progressTab !== "calendar" && (
        <section className="progress-panel text-sm text-white/65">
          No sections are currently enabled for this tab. Use <strong>Modify Progress</strong> below to turn sections on.
        </section>
      )}
      </div>

      <div className="progress-modify"><Button variant="outline" onClick={() => setCustomizeOpen(true)}>Modify Progress</Button><p className="mt-2 text-xs text-white/50">Choose the cards and sections you want to see.</p></div>
      <Dialog open={customizeOpen} onOpenChange={setCustomizeOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-xl"><DialogHeader><DialogTitle>Modify Progress</DialogTitle><DialogDescription className="text-white/60">Selections save automatically. Hiding a section keeps its data.</DialogDescription></DialogHeader><DisplayPreferences settings={state.settings} onUpdate={onUpdateSettings} showColors={false} /><DialogFooter><Button onClick={() => setCustomizeOpen(false)}>Done</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}
import { hasWorkingStrength, hasTrainingActivity, isWorkoutFullySkipped } from "../domain/completion";
