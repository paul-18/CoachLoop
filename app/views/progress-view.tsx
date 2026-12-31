/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";
import { useLocalDay } from "../pwa/use-local-day";

import { Activity, ArrowUpDown, Backpack, BarChart3, CalendarDays, ChevronLeft, ChevronRight, ChevronDown, Dumbbell, Footprints, Pencil, PersonStanding, RotateCcw, Save, Scale, SlidersHorizontal, Trash2, Trophy, Waves, X } from "lucide-react";
import { Fragment, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { skipReasonText } from "../domain/skip-reasons";
import { validMeasurementDate } from "../domain/training-workflow";

import { Button } from "@/components/ui/button";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { ListPicker } from "./list-picker";

import { BestLiftsCard } from "./best-lifts";
import { SinceCard, StartLineDialog, StartLineRow } from "./start-line";
import { TestCard } from "./test-card";
import { MonthSummaryDialog } from "./month-summary";
import { CardioWeeksCard, OverviewRows, WeekCard, type OverviewRow } from "./progress-overview";
import { readDecimalEntry } from "../domain/decimal-entry";
import { ActivityHistory, WaistTracking } from "./training-review";

import { coverageLevels } from "./coverage-scale";
import { MuscleBars } from "./muscle-targets";
import { YearMap } from "./year-map";
import { MuscleMappingDialog } from "./muscle-mapping-settings";
const BodyCoverageMap = lazy(() => import("./body-coverage-map").then((m) => ({ default: m.BodyCoverageMap })));
import { convertWeight } from "../domain/training-metrics";
import { daysCoveredText, buildExerciseTrends, localDateDaysEarlier, RECENT_STRENGTH_WINDOW_DAYS, type TrendPoint, type TrendSeries } from "../domain/training-insights";
import { coverageForLastDays, coverageSources, unmappedExerciseNamesLastDays, type MuscleGroup } from "../domain/training-coverage";
import { weeklyTrainingSignals } from "../domain/training-snapshot";
import { fewestMuscles, liftSummary } from "../domain/progress-overview";
import { exerciseHistoryFor } from "../domain/exercise-history";

import { DEFAULT_PROGRESS_SECTIONS, PROGRESS_SECTION_OPTIONS, liftsOrder, type LiftsSection, type ProgressSection } from "../domain/display-preferences";
import { weeklyCards, weeklyLoggedLabels } from "../domain/weekly-cards";
import { BodyweightChart } from "./bodyweight-chart";
import { bodyweightTrendSeries } from "../domain/progress-trends";
import { DisplayPreferences, type UpdateSettings } from "./display-preferences";
import { localDate, type AppSettings, type BodyweightEntry, type CardioEntry, type TrainingState, type Unit } from "../domain/training-types";

import { formatDate, summarizeWorkout, EmptyPanel } from "./shared";
import { ChoiceChips } from "./choice-chips";

const trendColors = ["var(--lime)", "var(--series-2)", "var(--series-3)"];

function dateLabel(value: string, withYear = false) {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) }).format(new Date(`${value}T12:00:00`));
}

function StrengthCoverageCard({
  state,
  today,
  onSaveMuscleMapping,
  onUpdateSettings,
}: {
  state: TrainingState;
  today: string;
  onUpdateSettings?: (update: (settings: AppSettings) => AppSettings) => void;
  onSaveMuscleMapping?: (name: string, target: { primary: MuscleGroup[]; secondary: MuscleGroup[] } | null) => void;
}) {
  const coverage = useMemo(() => coverageForLastDays(state, 7, today), [state, today]);
  const [selected, setSelected] = useState<MuscleGroup | null>(null);
  const [mappingExercise, setMappingExercise] = useState<string | null>(null);
  const levels = coverageLevels(state.settings);
  const active = selected ? coverage.find((entry) => entry.muscle === selected) : undefined;
  const sources = useMemo(() => selected ? coverageSources(state, selected, 7, today) : [], [state, selected, today]);
  const fewest = fewestMuscles(coverage).map((name) => `${name.toLowerCase()} ${coverage.find((entry) => entry.muscle === name)!.effectiveSets}`);
  const unmappedExercises = unmappedExerciseNamesLastDays(state, 7, today);
  return <section id="progress-muscles" className="progress-panel coverage-panel progress-jump">
    <div className="coverage-heading"><h2>Muscles, last 7 days</h2><div className="coverage-scale" role="group" aria-label="Coverage: charcoal is none; a brighter color means more completed set credit"><span>Less</span><div className="coverage-swatches">{levels.map(level => <i key={level.label} style={{ background: level.color }} title={`${level.label} hard sets`} />)}</div><span>More</span></div></div>
    <div className="coverage-illustration"><Suspense fallback={<div className="w-full" role="status" aria-label="Loading muscle map"><div className="coverage-body-map-skeleton" /></div>}><BodyCoverageMap levels={levels} bodyDiagram={state.settings.bodyDiagram ?? "male"} coverage={coverage} selected={selected} onSelect={setSelected} /></Suspense></div>
    {active ? (
      <>
        <div className="coverage-detail">
          <div>
            <span className="coverage-selected-label">Selected muscle</span>
            <h3>{active.muscle}</h3>
            <p>{active.days} training day{active.days === 1 ? "" : "s"}</p>
          </div>
          <strong>{active.effectiveSets % 1 ? active.effectiveSets.toFixed(1) : active.effectiveSets}<small> hard sets</small></strong>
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
    ) : <p className="coverage-scale-note">{fewest.length > 0 ? <>Fewest sets: <b>{fewest.join(", ")}</b>. </> : null}Tap a muscle to see its sets and exercises.</p>}
    <MuscleBars coverage={coverage} selected={selected} target={state.settings.muscleTarget} onSelect={setSelected} onTarget={onUpdateSettings ? (muscleTarget) => onUpdateSettings((settings) => ({ ...settings, muscleTarget })) : undefined} />
    {unmappedExercises.length > 0 && onSaveMuscleMapping && (
      <div className="coverage-unmapped" aria-label="Unmapped exercises">
        <p className="coverage-unmapped-title">Not on the map yet ({unmappedExercises.length}) · tap to pick the muscles</p>
        <div className="coverage-unmapped-chips">
          {unmappedExercises.map((name) => (
            <button key={name} type="button" onClick={() => setMappingExercise(name)} className="coverage-unmapped-chip">
              <span>{name}</span>
              <em>Pick</em>
            </button>
          ))}
        </div>
      </div>
    )}
    <details className="coverage-details-drawer" data-v162="coverage-details-drawer">
      <summary>
        <span>How sets count</span>
        <ChevronDown className="size-4 opacity-60" aria-hidden="true" />
      </summary>
      <p className="mt-3 text-xs leading-relaxed text-white/55">
        Colors: none · under 4 · 4–&lt;7 · 7–&lt;10 · 10+ hard sets. They count finished sets, not how hard each one was. Uses built-in movement rules and the muscles you picked yourself. Completed working sets add 1 set to primary muscles and 0.5 to secondary; warm-ups and cardio are excluded.{unmappedExercises.length ? ` Not on the map: ${unmappedExercises.join(", ")}.` : ""}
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

export function ActivityBreakdown({ state }: { state: TrainingState }) {
  const signals = weeklyTrainingSignals(state);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date();
    day.setDate(day.getDate() - 6 + index);
    return { date: localDate(day), label: new Intl.DateTimeFormat(undefined, { weekday: "narrow" }).format(day) };
  });
  const icons = { strength: Dumbbell, run: Footprints, ruck: Backpack, water_polo: Waves, circuit: RotateCcw, hyrox: Activity };
  const colors = { strength: "var(--lime)", run: "#7cbad9", ruck: "#bdd879", water_polo: "#6bcbd0", circuit: "#d0a9d9", hyrox: "#ffba66" };
  const cards = weeklyCards(state).map(card => ({ ...card, icon: icons[card.id as keyof typeof icons] ?? Activity, color: colors[card.id as keyof typeof colors] ?? "var(--lime)" }));
  const visibleCards = cards.filter(card => !card.empty);
  const loggedLabels = visibleCards.length === 0 && cards.length > 0 ? weeklyLoggedLabels(state) : [];
  const bodyweightOnlyWithStrengthOn =
    loggedLabels.length === 1
    && loggedLabels[0] === "Bodyweight strength"
    && cards.some((card) => card.id === "strength");
  const emptyMessage = !cards.length
    ? "No cards selected. Use Modify Progress at the top to choose what to show."
    : bodyweightOnlyWithStrengthOn
      ? "You logged bodyweight strength in the last 7 days. The Strength card tracks loaded sets only."
      : loggedLabels.length > 0
        ? `You trained in the last 7 days. No results match your selected cards (${loggedLabels.join(", ")}). Use Modify Progress at the top to turn matching cards on.`
        : "Nothing in the last 7 days yet. Finish a workout and the cards you pick with Modify Progress will show up here. The strength card counts loaded sets only, so bodyweight-only work stays off it.";
  return <section className="activity-breakdown"><h2 className="overview-label">Last 7 days</h2>{visibleCards.length ? <div className="activity-cards">{visibleCards.map((card) => <div key={card.title} className="activity-summary-card" style={{ "--activity-color": card.color } as React.CSSProperties}><div className="activity-summary-icon"><card.icon size={18} /></div><div className="activity-summary-text"><span>{card.title}</span><strong>{card.value.replace(" × reps", "")}</strong><small>{card.detail}</small></div><div className="activity-week" role="group" aria-label={`${card.title} logged on ${card.dates.length} day${card.dates.length === 1 ? "" : "s"}`}>{days.map((day) => <span key={day.date} title={day.date} className={card.dates.includes(day.date) ? "logged" : ""}>{day.label}</span>)}</div></div>)}</div> : <p className="progress-panel text-sm text-white/65">{emptyMessage}</p>}{visibleCards.length > 0 && signals.overlap && <p className="weekly-overlap">Hard run or ruck and lower-body lifting logged within a day of each other.</p>}</section>;
}

export type ProgressTabId = "all" | "strength" | "cardio" | "body" | "calendar";
const PROGRESS_TABS = [["all", "Overview"], ["strength", "Lifts"], ["cardio", "Cardio"], ["body", "Body"]] as const;

export function progressTabAllowsSection(tab: ProgressTabId, section: ProgressSection): boolean {
  // The calendar has its own page and no switch, so it never fills the Overview.
  if (tab === "all") return section !== "calendar";
  if (tab === "strength") return section === "coverage" || section === "balance" || section === "trends" || section === "benchmarks";
  if (tab === "body") return section === "bodyweight" || section === "waist";
  if (tab === "cardio") return section === "weekly" || section === "activities";
  return section === "calendar";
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

export function ProgressView({ onLogActivity, startCustomizing = false, onCustomizingOpened, demoActive = false, committing = false, activeWorkoutId = null, initialTab = "all", onResumeActive, onOpenPlanOnToday, onStartWorkoutOnDate, onPlanWorkoutOnDate, onUpdateSettings, onSaveMuscleMapping, state, onLogBodyweight, onDeleteBodyweight, onRemoveStartLine, onSaveWaist, onChangeActivityType, onOpenWorkoutInHistory, bodyweightPromptOpen = false, onBodyweightPromptChange, calendarRequest = 0, onCalendarOpened }: { onLogActivity?: () => void; startCustomizing?: boolean; onCustomizingOpened?: () => void; demoActive?: boolean; committing?: boolean; activeWorkoutId?: string | null; initialTab?: ProgressTabId; onResumeActive?: (id?: string) => void; onOpenPlanOnToday?: (id: string) => void; onStartWorkoutOnDate?: (date: string) => void; onPlanWorkoutOnDate?: (date: string) => void; onUpdateSettings: UpdateSettings; onSaveMuscleMapping?: (name: string, target: { primary: MuscleGroup[]; secondary: MuscleGroup[] } | null) => void; state: TrainingState; calendarRequest?: number; onCalendarOpened?: () => void; bodyweightPromptOpen?: boolean; onBodyweightPromptChange?: (open: boolean) => void; onSaveWaist: (entry: import("../domain/training-types").WaistEntry, replaceId?: string) => void; onLogBodyweight: (weight: number, unit: Unit, date: string, editingId?: string) => void; onDeleteBodyweight?: (entry: BodyweightEntry) => void; onRemoveStartLine?: () => void; onChangeActivityType: (workoutId: string, activityId: string, type: CardioEntry["activityType"]) => void; onOpenWorkoutInHistory?: (id: string) => void }) {
  const [customizeOpen, setCustomizeOpen] = useState(startCustomizing);
  useEffect(() => { if (startCustomizing) onCustomizingOpened?.(); }, [startCustomizing, onCustomizingOpened]);
  const [startLineOpen, setStartLineOpen] = useState(false);
  const startLine = state.settings.startLine, showSince = Boolean(startLine) && !state.settings.hideStartLineCard;
  const [monthOpen, setMonthOpen] = useState(false);
  const visible = state.settings.progressSections ?? DEFAULT_PROGRESS_SECTIONS;
  const show = (section: ProgressSection) => visible.includes(section);
  const today = useLocalDay();
  const [progressTab, setProgressTab] = useState<ProgressTabId>(initialTab);
  /** The Overview only links to a section; the page behind the link draws it. */
  const onPage = (section: ProgressSection) => progressTab !== "all" && show(section) && progressTabAllowsSection(progressTab, section);
  const tabHasVisibleSections = hasVisibleSectionsForProgressTab(visible, progressTab) || (progressTab === "all" && showSince);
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
    ?? trendSeries.find((series) => series.name.toLowerCase().startsWith("barbell bench press"))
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
        if (!calendarRequestRef.current && saved?.tab && PROGRESS_TABS.some(([key]) => key === saved.tab)) setProgressTab(saved.tab);
        else if (exitedDemo) setProgressTab("all");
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
    try { localStorage.setItem("coach-loop-progress", JSON.stringify({ exercises: selectedExercises, range, tab: progressTab === "calendar" ? "all" : progressTab })); } catch { /* Optional preferences never block logging. */ }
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
  // "Nov 22 – Dec 22" could be one month or three years.
  const chartYears = chartDates.length > 0 && (new Date(minDate).getFullYear() !== new Date(maxDateRaw).getFullYear() || new Date(maxDateRaw).getFullYear() !== new Date().getFullYear());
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
  const typedBodyweight = () => { const entry = readDecimalEntry(bodyweightValue, bodyweightUnit); return entry.ok && entry.value !== null ? entry.value : NaN; };
  const closeBodyweightDialog = () => { setBodyweightOpen(false); setEditingBodyweightId(null); onBodyweightPromptChange?.(false); };

  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const calendarPanelRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!calendarRequest) return;
    setProgressTab("calendar");
    setCalendarMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    if (progressTab !== "calendar") return;
    const frame = requestAnimationFrame(() => {
      calendarPanelRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
      onCalendarOpened?.();
    });
    return () => cancelAnimationFrame(frame);
  }, [calendarRequest, onCalendarOpened, progressTab]);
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

  const primary = selectedSeries[0];
  const primaryVisible = visibleSeries[0]?.points ?? [];
  const metricUnit = metric === "reps" ? "reps" : state.settings.defaultUnit;
  const primaryNow = primaryVisible.at(-1) ?? primary?.points.at(-1);
  const primaryChange = primaryVisible.length >= 2 ? Math.round(primaryVisible.at(-1)!.value - primaryVisible[0]!.value) : null;
  const chooseExercise = (key: string) => {
    const next = trendSeries.find((series) => series.key === key);
    if (!next) return;
    setSelectedExercises([key, ...selectedSeries.slice(1).filter((series) => series.key !== key && series.metric === next.metric).map((series) => series.key)]);
    setActivePoint(null);
  };
  const [jumpTo, setJumpTo] = useState<string | null>(null);
  const openTab = (tab: ProgressTabId, section?: string) => {
    setProgressTab(tab);
    window.scrollTo({ top: 0, behavior: "instant" });
    setJumpTo(section ?? null);
  };
  // The cards above can still grow for a moment (the chart and the muscle map load on their own), so keep the section in view until they settle.
  useEffect(() => {
    if (!jumpTo) return;
    const show = () => document.getElementById(jumpTo)?.scrollIntoView({ block: "start", behavior: "instant" });
    show();
    const observer = new ResizeObserver(show);
    const page = document.querySelector(".page-stack");
    if (page) observer.observe(page);
    const stop = () => { observer.disconnect(); setJumpTo(null); };
    const timer = window.setTimeout(stop, 1500);
    window.addEventListener("touchstart", stop, { once: true, passive: true });
    window.addEventListener("wheel", stop, { once: true, passive: true });
    return () => { observer.disconnect(); window.clearTimeout(timer); window.removeEventListener("touchstart", stop); window.removeEventListener("wheel", stop); };
  }, [jumpTo]);
  const overviewCoverage = useMemo(() => progressTab === "all" && visible.includes("coverage") ? fewestMuscles(coverageForLastDays(state, 7, today)) : [], [state, today, progressTab, visible]);
  const overviewRows: OverviewRow[] = [];
  if (progressTab === "all") {
    if (show("trends") && primary?.points.length) {
      const summary = liftSummary(primary, today, state.settings.defaultUnit);
      overviewRows.push({ id: "lift", icon: Dumbbell, title: primary.name, note: `Best: ${summary.best}`, value: summary.change ? `${summary.change} ${summary.covers}`.trim() : undefined, accent: Boolean(summary.change?.startsWith("+")), onOpen: () => openTab("strength") });
    } else if (show("trends") || show("balance")) overviewRows.push({ id: "lift", icon: Dumbbell, title: "Lifts", note: trendSeries.length ? "Your best sets" : "Starts with your first finished set", onOpen: () => openTab("strength") });
    if (show("coverage")) overviewRows.push({ id: "muscles", icon: PersonStanding, title: "Muscles", note: overviewCoverage.length ? `Fewest sets in 7 days: ${overviewCoverage.join(", ").toLowerCase()}` : "Which muscles you trained", onOpen: () => openTab("strength", "progress-muscles") });
    if (show("bodyweight")) overviewRows.push({ id: "bodyweight", icon: Scale, title: "Bodyweight", note: bwTrend.delta7d ? `${bwTrend.delta7d > 0 ? "Up" : "Down"} ${Math.abs(bwTrend.delta7d)} ${state.settings.defaultUnit} in ${bwTrend.deltaDays} ${bwTrend.deltaDays === 1 ? "day" : "days"}` : latestBodyweight ? `Last logged ${dateLabel(latestBodyweight.date)}` : "Log your first one", value: currentBodyweight !== null ? `${Number(currentBodyweight.toFixed(1))} ${state.settings.defaultUnit}` : undefined, onOpen: () => openTab("body") });
    else if (show("waist")) overviewRows.push({ id: "waist", icon: Scale, title: "Waist", note: latestWaist ? `Last logged ${dateLabel(latestWaist.date)}` : "Log your first one", onOpen: () => openTab("body") });
    if (show("benchmarks") && (state.benchmarks ?? []).some((item) => !item.deletedAt)) overviewRows.push({ id: "tests", icon: Trophy, title: "Tests", note: (state.benchmarks ?? []).filter((item) => !item.deletedAt).map((item) => item.name).slice(0, 3).join(", "), onOpen: () => openTab("strength", "progress-tests") });
    if (show("activities")) overviewRows.push({ id: "activities", icon: Footprints, title: "Activity history", note: "Runs, rides, circuits and more", onOpen: () => openTab("cardio") });
    if (show("monthly")) overviewRows.push({ id: "month", icon: CalendarDays, title: `${new Intl.DateTimeFormat(undefined, { month: "long" }).format(new Date(`${today}T12:00:00`))} summary`, note: "Your month on one page, ready to share", onOpen: () => setMonthOpen(true) });
  }

  const liftsCards: Record<LiftsSection, React.ReactNode> = {
    trends: onPage("trends") && <section id="progress-chart" className="progress-panel exercise-trend-panel progress-jump">
        {trendSeries.length ? (
          <>
            <div className="trend-top">
              <div>
                <p title={primary?.name}>{primary ? <><span className="trend-series-name" title={primary.name}>{primary.name}</span><small>{metric === "e1rm" ? "estimated best" : metric === "load" ? "best weight" : metric === "help" ? "help used, less is better" : "best reps"}</small></> : "Pick an exercise"}</p>
                {primaryNow && <h2>{Math.round(primaryNow.value)} {metricUnit}</h2>}
                {primaryNow && metric === "e1rm" && <small className="trend-when">best in the last {RECENT_STRENGTH_WINDOW_DAYS / 7} weeks</small>}
                {primaryChange ? <p className={`trend-moved${(metric === "help" ? primaryChange < 0 : primaryChange > 0) ? " is-up" : ""}`}>{primaryChange > 0 ? "+" : "−"}{Math.abs(primaryChange)} {metricUnit} {range === "all" ? "since you started" : daysCoveredText(primaryVisible)}</p> : null}
              </div>
              <ListPicker label="Choose exercise" hideLabel look="small" placeholder="Change" value={primary?.key ?? ""} groups={[{ items: trendSeries.map((series) => ({ value: series.key, label: series.name })) }]} onChange={chooseExercise} />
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
                    <text x={chart.left} y={chart.height - 10} className="trend-axis-label">{dateLabel(localDate(new Date(minDate)), chartYears)}</text>
                    <text x={chart.width - chart.right} y={chart.height - 10} textAnchor="end" className="trend-axis-label">{dateLabel(localDate(new Date(maxDateRaw)), chartYears)}</text>
                  </svg>
                </div>
                <div className="trend-detail">{activePoint ? <><strong title={activePoint.exercise}>{activePoint.exercise}</strong><span>{dateLabel(activePoint.point.date)} · {activePoint.point.setLabel}{activePoint.point.effort ? ` · ${activePoint.point.effort}` : ""}</span></> : <span>{selectedSeries.length ? "Tap a point to see the recorded set." : "Pick an exercise above."}</span>}</div>
                {showBodyweight && bodyweightPoints.length > 0 && <p className="mt-2 text-xs text-amber-200/65">Dashed gold line: bodyweight · right-hand scale.</p>}
              </>
            ) : <div className="trend-empty">{selectedExercises.length ? "No finished sets in this range. Try All." : "Choose an exercise to display."}</div>}
            <div className="range-switch" role="group" aria-label="Date range">{(["30", "90", "180", "all"] as const).map((value) => <button key={value} type="button" aria-pressed={range === value} className={range === value ? "active" : ""} onClick={() => setRange(value)}>{value === "180" ? "6 months" : value === "all" ? "All" : `${value} days`}</button>)}</div>
            <div className="trend-controls">
              <ListPicker label="Compare with" hideLabel look="small" value="" disabled={selectedExercises.length >= 3} placeholder={selectedExercises.length >= 3 ? "Three on the chart" : "Compare with…"} groups={[{ items: trendSeries.filter((series) => !selectedExercises.includes(series.key) && (!primary || series.metric === primary.metric)).map((series) => ({ value: series.key, label: series.name })) }]} onChange={(key) => { if (!selectedExercises.includes(key) && selectedExercises.length < 3) { setSelectedExercises([...selectedExercises, key]); setActivePoint(null); } }} />
              {selectedSeries.length > 1 && <div className="trend-legend">{selectedSeries.map((series, index) => <button key={series.key} type="button" onClick={() => { setSelectedExercises(selectedExercises.filter((item) => item !== series.key)); setActivePoint(null); }} style={{ "--series-color": trendColors[index] } as React.CSSProperties} aria-label={`Remove ${series.name} from chart`}><i className="trend-series-dot" /><span className="trend-series-name" title={series.name}>{series.name}</span><X /></button>)}</div>}
              {bodyweightPoints.length > 0 && <button type="button" aria-pressed={showBodyweight} onClick={() => setShowBodyweight((value) => !value)} className={showBodyweight ? "trend-bodyweight-toggle active" : "trend-bodyweight-toggle"}><i />Bodyweight</button>}
            </div>
            {selectedSeries[0] && selectedSeries[0].points.length > 0 && <Button type="button" variant="outline" className="exercise-trend-history-button mt-2 border-white/10 bg-transparent text-white" aria-label={`View ${selectedSeries[0].name} history`} onClick={() => setExerciseHistoryOpen(true)}>View exercise history</Button>}
          </>
        ) : <EmptyPanel icon={BarChart3} title="Your chart starts with one completed set" text="Record actual reps and, for weighted exercises, weight. Bodyweight movements chart best reps instead." />}
      </section>,
    balance: onPage("balance") && <BestLiftsCard state={state} today={today} currentBodyweight={currentBodyweight} onOpenChart={onPage("trends") ? (key) => { chooseExercise(key); document.getElementById("progress-chart")?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); } : undefined} />,
    coverage: onPage("coverage") && <StrengthCoverageCard state={state} today={today} onSaveMuscleMapping={onSaveMuscleMapping} onUpdateSettings={onUpdateSettings} />,
    benchmarks: onPage("benchmarks") && <section id="progress-tests" className="progress-panel progress-jump"><h2 className="font-bold">Tests</h2>{(state.benchmarks ?? []).some((item) => !item.deletedAt) ? <div className="test-list">{(state.benchmarks ?? []).filter((item) => !item.deletedAt).map((item) => <TestCard key={item.id} item={item} />)}</div> : <p className="mt-1 text-sm text-white/65">No tests yet.</p>}<p className="mt-2 text-sm text-white/60">Add results in Settings, Goals and dates. Normal workouts don’t count as tests.</p></section>,
  };
  const order = liftsOrder(state.settings.liftsOrder);

  return (
    <div className="page-stack">
      <section className="topline"><h1>Progress</h1><div className="progress-tools"><button type="button" aria-label="Training calendar" aria-pressed={progressTab === "calendar"} onClick={() => openTab(progressTab === "calendar" ? "all" : "calendar")}><CalendarDays aria-hidden="true" /></button><button type="button" aria-label="Modify Progress" onClick={() => setCustomizeOpen(true)}><SlidersHorizontal aria-hidden="true" /></button></div></section>
      <div
        className="progress-subtabs"
        role="tablist"
        aria-label="Progress sections"
        onKeyDown={(event) => {
          const tabs = PROGRESS_TABS.map(([key]) => key);
          const idx = Math.max(0, tabs.findIndex((key) => key === progressTab));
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
        {PROGRESS_TABS.map(([key, label]) => (
          <button key={key} id={`progress-tab-${key}`} type="button" role="tab" tabIndex={progressTab === key || (progressTab === "calendar" && key === "all") ? 0 : -1} aria-selected={progressTab === key} aria-controls="progress-tabpanel" className={progressTab === key ? "active" : ""} onClick={() => setProgressTab(key)}>{label}</button>
        ))}
      </div>
      <div id="progress-tabpanel" role="tabpanel" {...(progressTab === "calendar" ? { "aria-label": "Training calendar" } : { "aria-labelledby": `progress-tab-${progressTab}` })} className="space-y-4">
      {progressTab === "all" && <>{show("weekly") && <><WeekCard state={state} today={today} /><ActivityBreakdown state={state} /></>}{showSince && <SinceCard state={state} today={today} onChange={() => setStartLineOpen(true)} />}<OverviewRows rows={overviewRows} /></>}
      {progressTab === "cardio" && show("weekly") && <CardioWeeksCard state={state} today={today} onOpenWorkout={onOpenWorkoutInHistory} onLogActivity={onLogActivity} />}
      {onPage("bodyweight") && <section className="progress-panel">
        <div className="bodyweight-quicklog"><div><p className="eyebrow">Bodyweight</p><h2>{currentBodyweight !== null ? `${Number(currentBodyweight.toFixed(1))} ${state.settings.defaultUnit}` : "No bodyweight logged"}</h2><p className="mt-1 text-sm text-white/60">{latestBodyweight ? `Last logged ${dateLabel(latestBodyweight.date)}${latestBodyweight.unit === state.settings.defaultUnit ? "" : ` as ${latestBodyweight.weight} ${latestBodyweight.unit}`}` : "Log when it suits you."}</p></div><Button type="button" onClick={() => openBodyweightDialog()} aria-label="Log bodyweight" className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Scale /> Log</Button></div>
        <BodyweightChart points={bwTrend.points} unit={state.settings.defaultUnit} today={today} width={compactChart ? 360 : 760} line={startLine} />
        <StartLineRow line={startLine} today={today} onOpen={() => setStartLineOpen(true)} />
        {latestWaist && <p className="body-composition-line">Waist {Number(latestWaist.cm.toFixed(1))} cm ({dateLabel(latestWaist.date)})</p>}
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
      {order.map((id) => <Fragment key={id}>{liftsCards[id]}</Fragment>)}
      {progressTab === "strength" && order.filter(onPage).length > 1 && <button type="button" className="start-second" onClick={() => setCustomizeOpen(true)}><ArrowUpDown aria-hidden="true" /> Change order</button>}
      <Dialog open={exerciseHistoryOpen} onOpenChange={setExerciseHistoryOpen}><DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="max-h-[85dvh] min-w-0 overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-md"><DialogHeader><DialogTitle className="exercise-history-title">{selectedSeries[0]?.name ?? "Exercise"} history</DialogTitle><DialogDescription className="text-white/50">Completed sets from all recorded sessions, including labelled warm-ups. Planned and skipped work is excluded.</DialogDescription></DialogHeader><div className="space-y-3">{exerciseHistory.slice(0, exerciseHistoryLimit).map((entry) => <section key={entry.id} className="min-w-0 rounded-xl border border-white/10 bg-black/15 p-3"><p className="exercise-history-session text-xs text-white/55">{formatDate(entry.date)} · {entry.workoutName}</p><ul className="mt-2 space-y-1.5">{entry.sets.map((set, index) => <li key={index} className="break-words text-sm text-white/80">{set}</li>)}</ul></section>)}{exerciseHistory.length > exerciseHistoryLimit && <Button variant="outline" onClick={() => setExerciseHistoryLimit(limit => limit + 30)}>Show 30 more sessions</Button>}<p role="status" className="text-sm text-white/60">Showing {Math.min(exerciseHistoryLimit, exerciseHistory.length)} of {exerciseHistory.length} {exerciseHistory.length === 1 ? "session" : "sessions"}</p></div></DialogContent></Dialog>
      <Dialog open={bodyweightOpen} onOpenChange={(open) => { setBodyweightOpen(open); if (!open) { setEditingBodyweightId(null); onBodyweightPromptChange?.(false); } }}>
        <DialogContent onOpenAutoFocus={(event) => event.preventDefault()} className="border-white/10 bg-[#151713] text-white sm:max-w-md"><DialogHeader className="text-left"><DialogTitle>{editingBodyweightId ? "Edit bodyweight" : "Log bodyweight"}</DialogTitle><DialogDescription className="text-white/65">One optional measurement. Logging the same date updates that day’s entry.</DialogDescription></DialogHeader><div className="grid gap-4 py-2 sm:grid-cols-[1fr_110px]"><label className="field-label">Weight<Input value={bodyweightValue} onChange={(event) => setBodyweightValue(event.target.value)} inputMode="decimal" placeholder="e.g. 180" className="mt-2 border-white/10 bg-black/20" /></label><ChoiceChips label="Unit" value={bodyweightUnit} options={[["lb", "lb"], ["kg", "kg"]]} onChange={(unit) => { const value = typedBodyweight(); if (value > 0) setBodyweightValue(String(Number(convertWeight(value, bodyweightUnit, unit).toFixed(4)))); setBodyweightUnit(unit); }} /><label className="field-label sm:col-span-2">Date<Input type="date" max={today} value={bodyweightDate} onChange={(event) => setBodyweightDate(event.target.value)} className="mt-2 border-white/10 bg-black/20" /></label></div><DialogFooter><Button variant="outline" onClick={closeBodyweightDialog} className="border-white/10 bg-transparent text-white">Cancel</Button><Button onClick={() => { const value = typedBodyweight(); if (!Number.isFinite(value) || value <= 0 || value > 1500) return toast.error("Enter a realistic bodyweight"); if (!validMeasurementDate(bodyweightDate) || bodyweightDate > today) return toast.error("Use a valid date that is not in the future"); onLogBodyweight(value, bodyweightUnit, bodyweightDate, editingBodyweightId ?? undefined); closeBodyweightDialog(); }} className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"><Save /> Save bodyweight</Button></DialogFooter></DialogContent>
      </Dialog>


      {onPage("activities") && <ActivityHistory state={state} onChangeActivityType={onChangeActivityType} />}
      {onPage("waist") && <WaistTracking state={state} onSave={onSaveWaist} demoActive={demoActive} />}
      {progressTab === "calendar" && (() => {
        const activeEvents = (state.scheduleContext?.events ?? []).filter((entry) => !entry.deletedAt);
        const activePhases = (state.scheduleContext?.phases ?? []).filter((phase) => !phase.deletedAt);
        const selectedDayEvents = selectedDate ? activeEvents.filter((entry) => entry.date === selectedDate) : [];
        const selectedDayPhases = selectedDate ? activePhases.filter((phase) => phase.start <= selectedDate && selectedDate <= phase.end) : [];
        return <><section ref={calendarPanelRef} className="progress-panel">
        <div className="progress-heading calendar-head"><div><h2>{new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(calendarMonth)}</h2>{activityWorkouts.length === 0 && activeEvents.length === 0 && activePhases.length === 0 && <p className="mt-1 text-xs text-white/60">No sessions logged yet — tap any date to log.</p>}</div><div className="calendar-nav"><button type="button" className="calendar-today-btn" onClick={jumpToCalendarToday}>Today</button><button type="button" aria-label="Previous month" onClick={() => { setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)); setSelectedDate(null); }}><ChevronLeft /></button><button type="button" aria-label="Next month" onClick={() => { setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)); setSelectedDate(null); }}><ChevronRight /></button></div></div>
        <div className="calendar-legend"><span className="trained">Trained</span>{activityWorkouts.some((workout) => workout.status === "planned") && <span className="planned">Planned</span>}{activeEvents.length > 0 && <span className="event">Event</span>}<small>Tap a day for details</small></div>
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
            const trained = markers.some((marker) => marker === "strength" || marker === "cardio" || marker === "active");
            const ariaParts = [
              workouts.length ? workouts.map((w) => `${w.name}, ${w.status}`).join("; ") : "",
              dayEvents.map((e) => `Event: ${e.label}`).join("; "),
              dayPhases.map((p) => `Period: ${p.label}`).join("; "),
            ].filter(Boolean);
            return <button key={key} type="button" aria-label={`${dateLabel(key)}: ${ariaParts.length ? ariaParts.join("; ") : "No training recorded"}`} aria-pressed={selectedDate === key} className={`calendar-day ${day.getMonth() !== calendarMonth.getMonth() ? "outside" : ""} ${key === today ? "is-today" : ""} ${dayPhases.length > 0 ? "in-period" : ""} ${trained ? "is-on" : markers.includes("planned") ? "is-planned" : ""} ${selectedDate === key ? "selected" : ""}`} onClick={() => setSelectedDate(key)}><span>{day.getDate()}</span>{dayEvents.length > 0 && <i aria-hidden="true" className="calendar-event-dot" />}</button>;
          })}
        </div>
        {selectedDate && <div className="calendar-detail" aria-live="polite"><strong>{dateLabel(selectedDate)}{selectedDate === today ? " · Today" : ""}</strong>{selectedDayEvents.map((entry) => <span key={entry.id} className="min-w-0 break-words text-xs text-pink-300">Event · {entry.label}</span>)}{selectedDayPhases.map((phase) => <span key={phase.id} className="min-w-0 break-words text-xs text-white/65">Period · {phase.label} ({formatDate(phase.start)} – {formatDate(phase.end)})</span>)}{selectedDayWorkouts.length ? selectedDayWorkouts.map((workout) => {
          const isSkippedDay = workout.status === "skipped" || isWorkoutFullySkipped(workout);
          const subtitle = isSkippedDay
            ? ` · Skipped${workout.skipReason ? `: ${skipReasonText(workout.skipReason)}` : ""}`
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
                className="min-h-11 border-white/12 bg-black/20 text-xs text-white"
              >
                + Log workout
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => openBodyweightDialog(selectedDate)}
              className="min-h-11 border-white/12 bg-black/20 text-xs text-white"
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
      </section>
        <YearMap state={state} today={today} onPickMonth={(month) => { setCalendarMonth(month); setSelectedDate(null); calendarPanelRef.current?.scrollIntoView({ block: "start" }); }} /></>;
      })()}

      {!tabHasVisibleSections && progressTab !== "calendar" && (
        <section className="progress-panel text-sm text-white/65">
          Everything on this page is hidden. Nothing is lost. Use <strong>Modify Progress</strong> at the top to turn some on.
        </section>
      )}
      </div>

      {startLineOpen && <StartLineDialog line={startLine} points={bwTrend.points} unit={state.settings.defaultUnit} today={today} onSave={(next) => { onUpdateSettings((current) => ({ ...current, startLine: next })); toast.success("Start line saved"); }} onRemove={() => onRemoveStartLine?.()} onClose={() => setStartLineOpen(false)} />}
      {monthOpen && <MonthSummaryDialog state={state} today={today} onClose={() => setMonthOpen(false)} />}
      <Dialog open={customizeOpen} onOpenChange={setCustomizeOpen}><DialogContent className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#151713] text-white sm:max-w-xl"><DialogHeader><DialogTitle>Modify Progress</DialogTitle><DialogDescription className="text-white/60">Selections save automatically. Hiding a section keeps its data.</DialogDescription></DialogHeader><DisplayPreferences settings={state.settings} onUpdate={onUpdateSettings} /><DialogFooter><Button onClick={() => setCustomizeOpen(false)}>Done</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}
import { hasWorkingStrength, hasTrainingActivity, isWorkoutFullySkipped } from "../domain/completion";
