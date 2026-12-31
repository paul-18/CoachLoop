"use client";

import { skipReasonText } from "../domain/skip-reasons";
import { outOfTen } from "../domain/effort-scale";
import { canonicalExerciseName, nameMatchesQuery } from "../domain/exercise-identity";
import { Calendar, ChevronDown, ChevronUp, Copy, Download, Files, History, MoreHorizontal, Redo2, Search, Share, SquarePen, Trash2, X } from "lucide-react";
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

import { ListPicker } from "./list-picker";

import { RunPlan } from "./run-plan";

const ShareCardDialog = lazy(() => import("./share-card-dialog").then((m) => ({ default: m.ShareCardDialog })));
const HyroxResults = lazy(() => import("./hyrox-ui").then((m) => ({ default: m.HyroxResults })));

import { workoutToText } from "../interchange/coach-export";
import { canSerializeFitlogV3 } from "../interchange/fitlog";
import { copyWorkoutFitlog } from "./copy-fitlog";

import { exportCompletedHistory } from "../interchange/history-export";

import { loadTimesReps, performedReps, performedWeight } from "../domain/training-metrics";

import { localDate, type TrainingState, type Unit, type WorkoutSession } from "../domain/training-types";
import { useLocalDay } from "../pwa/use-local-day";

import { MobilityMoves, copyText, downloadText, countLabel, formatDate, historyLine, summarizeWorkout, orderedWorkoutBlocks, EmptyPanel } from "./shared";
import { workoutDisplayTitle } from "../domain/progress-trends";
import { workoutComplianceSummary } from "../domain/compliance-summary";
import { FirstWorkoutNote } from "./first-workout-note";
import { WorkoutDateDialog } from "./workout-date-dialog";

import { activityStillOpen, performedDuration, performedDistance, formatMeasure, minutesText, hasCompletedActivityWork, activityHistoryLabel, exerciseSetProgress, hasDoneWork, isWorkoutFullySkipped, roundsText, setDisplayNumbers, supersetLabels, swappedOriginalExerciseMap } from "../domain/completion";
import { isCrossfit, wodHeading, wodOf } from "../domain/crossfit";
import { effortLines } from "../domain/activity-logging";
import { allWorkoutPersonalRecordIds, workoutPersonalRecords } from "../domain/personal-records";
import { formatSegmentMeasure, segmentCountLabel, segmentGroupProgress, segmentMeasure, segmentMismatch } from "../domain/activity-segments";

import { WorkoutVolume } from "./workout-badges";

const historyUiKey = "coach-loop-history-view";
type HistoryFilter = "all" | "lifting" | "cardio" | "skipped";
/** Skipped days are named apart, never counted as training. */
const weekCount = ({ done, skipped }: { done: number; skipped: number }) => [done > 0 ? countLabel(done, "workout") : "", skipped > 0 ? `${skipped} skipped` : ""].filter(Boolean).join(" · ");
const NONE_IN_FILTER: Record<Exclude<HistoryFilter, "all">, string> = { lifting: "No lifting yet", cardio: "No cardio yet", skipped: "Nothing skipped" };
const FILTERS: [HistoryFilter, string][] = [["all", "All"], ["lifting", "Lifting"], ["cardio", "Cardio"], ["skipped", "Skipped"]];

/** "This week", "Last week" or the Monday it started on. */
function weekHeading(monday: string, today: string): string {
  const weeks = Math.round((Date.parse(`${mondayOf(today)}T12:00:00Z`) - Date.parse(`${monday}T12:00:00Z`)) / 604800000);
  return weeks === 0 ? "This week" : weeks === 1 ? "Last week" : `Week of ${formatDate(monday)}`;
}
function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return localDate(d);
}

function savedHistoryUi(): { search: string; filter: HistoryFilter; expanded: string | null; page: number | null } {
  try {
    const saved = JSON.parse(sessionStorage.getItem(historyUiKey) ?? "null") as Record<string, unknown> | null;
    return {
      search: typeof saved?.search === "string" ? saved.search : "",
      filter: FILTERS.find(([value]) => value === saved?.filter)?.[0] ?? "all",
      expanded: typeof saved?.expanded === "string" ? saved.expanded : null,
      page: typeof saved?.page === "number" && Number.isSafeInteger(saved.page) && saved.page >= 0 ? saved.page : null,
    };
  } catch { return { search: "", filter: "all", expanded: null, page: null }; }
}

function compactSegments(activity: WorkoutSession["cardio"][number]) {
  const groups = new Map<string, NonNullable<typeof activity.segments>>();
  for (const segment of activity.segments ?? []) {
    const key = segment.groupId ?? segment.id;
    groups.set(key, [...(groups.get(key) ?? []), segment]);
  }
  return [...groups.entries()].map(([key, parts]) => {
    if (parts[0]?.groupId) {
      const progress = segmentGroupProgress(parts);
      const groupWord = activity.activityType === "circuit" ? "rounds" : activity.activityType === "swim" ? "sets" : "repeats";
      return { key, label: `Repeat group · ${progress.roundsDone} of ${progress.roundsTotal} ${groupWord} done · ${progress.done} of ${progress.total} intervals done` };
    }
    const segment = parts[0];
    if (!segment) return { key, label: "" };
    const segDist = (m: number) => m >= 1000 ? `${formatMeasure(m / 1000)} km` : `${formatMeasure(m)} m`;
    const metrics = segment.status === "completed"
      ? [segment.plannedDurationSec != null ? minutesText(segment.plannedDurationSec / 60) : "", segment.kind !== "rest" && segment.plannedDistanceM != null ? segDist(segment.plannedDistanceM) : ""]
      : segment.status === "modified" ? [segment.actualDurationSec != null ? `${minutesText(segment.actualDurationSec / 60)} measured` : "", segment.kind !== "rest" && segment.actualDistanceM != null ? `${segDist(segment.actualDistanceM)} measured` : ""] : [];
    return { key, label: `${segment.label?.trim() ? `${segment.label.trim()} · ` : ""}${segment.kind} · ${segment.status}${metrics.filter(Boolean).length ? ` · ${metrics.filter(Boolean).join(" · ")}` : ""}` };
  });
}

function HistoryWorkoutDetails({ workout, unit, state }: { workout: WorkoutSession; unit: Unit; state: TrainingState }) {
  const prs = useMemo(() => workoutPersonalRecords(state, workout), [state, workout]);
  const supersets = useMemo(() => supersetLabels(workout), [workout]);
  const swapped = useMemo(() => swappedOriginalExerciseMap(workout), [workout]);
  if (workout.hyrox) return <><Suspense fallback={null}><HyroxResults workout={workout} unit={unit} history={state.workouts} /></Suspense>{workout.notes && <p className="hyrox-muted">Your notes: {workout.notes}</p>}</>;
  return (
    <div className="history-details">
      {orderedWorkoutBlocks(workout).map((block) => {
        if (block.type === "exercise") {
          const exercise = block.exercise;
          const progress = exerciseSetProgress(exercise.sets);
          const supersetLabel = supersets.get(exercise.id);
          return (
            <details key={exercise.id} className="history-exercise" open={exercise.sets.length <= 6 ? true : undefined}>
              <summary className="history-detail-heading">
                <div><h3>{supersetLabel && <span className="superset-badge mr-1.5">{supersetLabel}</span>}{exercise.name}</h3>{exercise.notes && <p>Your note: {exercise.notes}</p>}</div>
                <span className="flex shrink-0 items-center gap-2"><Badge variant="outline" className="border-white/9 text-white/60">{progress.skippedOnly ? "Skipped" : `${progress.done}/${progress.total} ${progress.total === 1 ? "set" : "sets"}`}</Badge><ChevronDown className="history-chevron" /></span>
              </summary>
              {exercise.coachNotes && <details className="history-extra"><summary>Coach cue<ChevronDown aria-hidden="true" /></summary><p>{exercise.coachNotes}</p></details>}
              {exercise.sets.length ? (
                <div className="history-set-list">
                  {(() => {
                    const numbers = setDisplayNumbers(exercise.sets);
                    return exercise.sets.map((set, index) => {
                      const weight = set.completed ? performedWeight(set) : set.plannedWeight;
                      const reps = set.completed ? performedReps(set) : set.plannedReps;
                      const pr = prs.get(set.id);
                      return (
                        <div key={set.id} className={`history-set-compact ${set.completed ? "" : "incomplete"}`}>
                          <span className="history-set-index">{numbers[index]?.short ?? index + 1}</span>
                          <strong>{loadTimesReps(set, weight, reps, "?")}{pr && <span className="set-pr-badge ml-1.5" title={pr.summary}>PR</span>}{set.failure && <span className="ml-1.5 rounded bg-amber-400/20 px-1 py-0.5 text-xs font-extrabold text-amber-200" title="Failure set">F</span>}{set.dropSet && <span className="ml-1.5 rounded bg-sky-400/20 px-1 py-0.5 text-xs font-extrabold text-sky-200" title="Drop set">D</span>}</strong>
                          <small>{set.completed ? set.rpe ? `RPE ${set.rpe}` : set.rir ? `${set.rir} RIR` : "" : set.skipped ? swapped.has(exercise.id) ? "Swapped" : "Skipped" : "Not done"}</small>
                          {set.notes && <p className="history-set-note">{set.notes}</p>}
                        </div>
                      );
                    });
                  })()}
                </div>
              ) : <p className="history-empty-copy">No sets recorded.</p>}
            </details>
          );
        }
        const item = block.activity;
        const duration = item.skipped ? null : hasCompletedActivityWork(item) ? performedDuration(item) : item.actualDurationMin !== null ? item.actualDurationMin : item.plannedDurationMin;
        const distance = item.skipped ? null : hasCompletedActivityWork(item) ? performedDistance(item) : item.actualDistanceKm !== null ? item.actualDistanceKm : item.plannedDistanceKm;
        const durationLabel = item.skipped ? "Not recorded" : duration !== null ? minutesText(duration) : item.segments?.length ? formatSegmentMeasure(segmentMeasure(item, "duration"), "duration", minutesText) : "Not recorded";
        const distanceLabel = item.skipped ? "Not recorded" : distance !== null ? `${item.activityType === "swim" || item.activityType === "row" ? `${formatMeasure(distance * 1000)} m` : `${formatMeasure(distance)} km`}` : item.segments?.length ? formatSegmentMeasure(segmentMeasure(item, "distance"), "distance") : "Not recorded";
        const mismatch = segmentMismatch(item);
        const badgeLabel = activityHistoryLabel(item);
        const segSummary = item.segments?.length ? segmentCountLabel(item.segments) : "";
        const runDur = item.segments?.length && item.activityType === "run" ? segmentMeasure(item, "duration", "run") : null;
        const runDist = item.segments?.length && item.activityType === "run" ? segmentMeasure(item, "distance", "run") : null;
        const walkDur = item.segments?.length && item.activityType === "run" ? segmentMeasure(item, "duration", "walk") : null;
        const walkDist = item.segments?.length && item.activityType === "run" ? segmentMeasure(item, "distance", "walk") : null;
        const hasSegmentEvidence = (measure: ReturnType<typeof segmentMeasure>) =>
          Boolean(measure && (measure.value !== null || (!measure.fullyRecorded && measure.done > 0)));
        const hasRunTotals = item.segments?.length && item.activityType === "run" && item.segments.some(s => s.kind === "run") && (hasSegmentEvidence(runDur) || hasSegmentEvidence(runDist));
        const hasWalkTotals = item.segments?.length && item.activityType === "run" && item.segments.some(s => s.kind === "walk") && (hasSegmentEvidence(walkDur) || hasSegmentEvidence(walkDist));
        const itemComplete = Boolean(item.completed && !item.skipped && !activityStillOpen(item));
        return (
          <section key={item.id} className={`history-exercise ${itemComplete ? "" : "history-activity-incomplete"}`}>
            <div className="history-detail-heading"><div><h3>{item.name}</h3><p className={isCrossfit(item) ? undefined : "capitalize"}>{isCrossfit(item) ? wodHeading(wodOf(item)) : item.activityType.replace("_", " ")}</p></div><Badge variant="outline" className={item.skipped ? "border-amber-300/15 text-amber-200/65" : itemComplete ? "border-sky-300/15 text-sky-200/75" : "border-amber-300/15 text-amber-200/65"}>{badgeLabel}</Badge></div>
            {item.coachNotes && <details className="history-extra"><summary>Coach cue<ChevronDown aria-hidden="true" /></summary><p>{item.coachNotes}</p></details>}
            {item.segments?.length ? <div className="history-segments">{segSummary && segSummary !== badgeLabel && <p className="text-sm text-white/65">{segSummary}</p>}<div className="mt-2 space-y-1">{compactSegments(item).map(row => <p key={row.key} className="text-xs text-white/55">{row.label}</p>)}</div></div> : null}
            {(hasRunTotals || hasWalkTotals) ? <div className="mt-2 space-y-1">{hasRunTotals && <p className="text-xs text-white/55">Running only: {[hasSegmentEvidence(runDur) ? formatSegmentMeasure(runDur, "duration", minutesText) : "", hasSegmentEvidence(runDist) ? formatSegmentMeasure(runDist, "distance") : ""].filter((text, index, all) => text && all.indexOf(text) === index).join(" · ")}</p>}{hasWalkTotals && <p className="text-xs text-white/55">Walking only: {[hasSegmentEvidence(walkDur) ? formatSegmentMeasure(walkDur, "duration", minutesText) : "", hasSegmentEvidence(walkDist) ? formatSegmentMeasure(walkDist, "distance") : ""].filter((text, index, all) => text && all.indexOf(text) === index).join(" · ")}</p>}</div> : null}
            {mismatch && <p role="note" className="mt-2 rounded-lg border border-amber-300/25 p-2 text-xs text-amber-100">{mismatch.message}</p>}
            <MobilityMoves moves={item.mobilityMoves} className="mt-3" />
            {!item.skipped && (item.efforts?.length ?? 0) > 0 && <div className="history-efforts">
              {effortLines(item.efforts!.filter((effort) => effort.completed), item.effortLoadUnit ?? "lb").map((line, index) => <div key={index}><strong>{line}</strong></div>)}
              {item.efforts!.some((effort) => !effort.completed) && <div><span>Not done: {effortLines(item.efforts!.filter((effort) => !effort.completed), item.effortLoadUnit ?? "lb").join(" + ")}</span></div>}
            </div>}
            {isCrossfit(item) && item.intervals && <ol className="history-wod">{wodOf(item).moves.map((move, index) => <li key={index}>{move}</li>)}</ol>}
            <div className="history-cardio-grid">
              {(duration !== null || !(item.efforts?.length) || Boolean(item.segments?.length)) && <div><small>Duration</small><strong>{durationLabel}</strong></div>}
              {!item.segments?.length && (item.roundsDone ?? 0) > 0 && <div><small>Rounds</small><strong>{roundsText(item)}</strong></div>}
              {!(["mobility", "soccer", "grappling", "yoga", "water_polo", "circuit", "force"].includes(item.activityType)) && (distance !== null || !(item.efforts?.length) || Boolean(item.segments?.length)) && <div><small>Distance</small><strong>{distanceLabel}</strong></div>}
              {!item.skipped && item.activityType === "ruck" && <div><small>Ruck load</small><strong>{item.ruckLoad !== null ? `${item.ruckLoad} ${item.ruckLoadUnit}` : "Not recorded"}</strong></div>}
            </div>
            {item.activityType === "run" && item.intervals && <RunPlan text={item.intervals} />}
            {!item.skipped && (item.effort || item.intensity || item.averageHr !== null || item.elevationM !== null || item.pace || (item.activityType === "bike" && item.speedKmh != null) || (item.intervals && item.activityType !== "run" && !isCrossfit(item))) && <details className="history-extra"><summary>More activity details<ChevronDown aria-hidden="true" /></summary><div className="history-cardio-grid">{item.effort && <div><small>Effort</small><strong>{outOfTen(item.effort)}</strong></div>}{item.intensity && <div><small>Intensity</small><strong>{item.intensity}</strong></div>}{item.averageHr !== null && <div><small>Average HR</small><strong>{item.averageHr} bpm</strong></div>}{item.elevationM !== null && <div><small>Elevation</small><strong>{item.elevationM} m</strong></div>}{item.pace && <div><small>Pace</small><strong>{item.pace}</strong></div>}{item.activityType === "bike" && item.speedKmh != null && <div><small>Avg speed</small><strong>{formatMeasure(item.speedKmh)} km/h</strong></div>}</div>{item.intervals && item.activityType !== "run" && !isCrossfit(item) && <p className="history-detail-note">{item.intervals}</p>}</details>}
            {item.notes && <p className="history-detail-note"><strong>Your note:</strong> {item.notes}</p>}
          </section>
        );
      })}
      {(workout.sessionRpe || workout.notes || workout.coachNotes) && (
        <section className="history-session-note">
          {workout.sessionRpe && <p><strong>Session effort</strong> RPE {workout.sessionRpe}</p>}
          {workout.coachNotes && <p className="text-white/60"><strong>Session coach cue</strong> {workout.coachNotes}</p>}
          {workout.notes && <p><strong>Your notes</strong> {workout.notes}</p>}
        </section>
      )}
      <WorkoutVolume workout={workout} unit={unit} />
    </div>
  );
}

export function HistoryView({
  existingWorkoutRequest,
  onExistingWorkoutOpened,
  state,
  onEdit,
  onRepeat,
  onReplan,
  onSaveTemplate,
  onDelete,
  onUpdateWorkout,
  onDismissFirstNote,
  demoActive = false,
  committing = false,
}: {
  existingWorkoutRequest?: string | null;
  onExistingWorkoutOpened?: () => void;
  state: TrainingState;
  onEdit: (id: string) => void;
  onRepeat: (id: string) => void;
  onReplan: (id: string) => void;
  onSaveTemplate?: (id: string) => void;
  onDelete: (id: string) => void;
  onUpdateWorkout?: (workout: WorkoutSession) => void;
  onDismissFirstNote?: () => void;
  demoActive?: boolean;
  committing?: boolean;
}) {
  const [initialUi] = useState(() => demoActive ? { search: "", filter: "all" as const, expanded: null, page: null } : savedHistoryUi());
  const today = useLocalDay();
  const [search, setSearch] = useState(initialUi.search);
  const [statusFilter, setStatusFilter] = useState<HistoryFilter>(initialUi.filter);
  const [expanded, setExpanded] = useState<string | null>(initialUi.expanded);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);
  const [dateEditWorkout, setDateEditWorkout] = useState<WorkoutSession | null>(null);
  const dateEditReturnFocus = useRef<HTMLButtonElement | null>(null);
  const historyOptionsRef = useRef<HTMLButtonElement>(null);
  const deleteButtons = useRef(new Map<string, HTMLButtonElement>());
  const [searchOpen, setSearchOpen] = useState(Boolean(initialUi.search));
  const searchRef = useRef<HTMLInputElement>(null);
  const wasSearchOpen = useRef(searchOpen);
  useEffect(() => { if (searchOpen && !wasSearchOpen.current) searchRef.current?.focus(); wasSearchOpen.current = searchOpen; }, [searchOpen]);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");
  const [exportExercise, setExportExercise] = useState("");
  const exportRangeInvalid = Boolean(exportFrom && exportTo && exportFrom > exportTo);
  const exportText = useMemo(() => exportOpen && !exportRangeInvalid ? exportCompletedHistory(state, { from: exportFrom, to: exportTo, exercise: exportExercise }) : "", [exportOpen, exportRangeInvalid, state, exportFrom, exportTo, exportExercise]);
  const exportTitleRef = useRef<HTMLHeadingElement>(null);
  const exportExercises = useMemo(() => {
    if (!exportOpen) return [];
    const seen = new Map<string, string>();
    for (const workout of state.workouts) {
      if (workout.status !== "completed") continue;
      for (const exercise of workout.exercises) {
        if (!exercise.sets.some((set) => set.completed && !set.skipped)) continue;
        const trimmed = exercise.name.trim();
        const key = trimmed.toLocaleLowerCase();
        if (trimmed && !seen.has(key)) seen.set(key, trimmed);
      }
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b));
  }, [state.workouts, exportOpen]);
  const [shareWorkout, setShareWorkout] = useState<WorkoutSession | null>(null);
  const trimmedSearch = search.trim();
  const hasAnyHistory = state.workouts.some((workout) => workout.status === "completed" || workout.status === "skipped");
  const workouts = useMemo(() => [...state.workouts]
    .filter((workout) => workout.status === "completed" || workout.status === "skipped")
    .filter((workout) => {
      if (statusFilter === "all") return true;
      if (statusFilter === "skipped") return isWorkoutFullySkipped(workout);
      if (workout.status !== "completed" || isWorkoutFullySkipped(workout)) return false;
      if (statusFilter === "lifting") return workout.exercises.some((exercise) => exercise.sets.some((set) => set.completed && !set.skipped));
      if (statusFilter === "cardio") return Boolean(workout.hyrox) || workout.cardio.some((item) => !item.skipped && hasCompletedActivityWork(item));
      return true;
    })
    .filter((workout) => {
      if (!trimmedSearch) return true;
      // Linked names are searchable too, so an old spelling is found by its new name.
      const names = [workout.name, workout.skipReason, skipReasonText(workout.skipReason), ...workout.exercises.flatMap((exercise) => [exercise.name, canonicalExerciseName(exercise.name, state.exerciseAliases)]), ...workout.cardio.map((item) => item.name)];
      return names.some((name) => nameMatchesQuery(name, trimmedSearch));
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? b.skippedAt ?? "").localeCompare(a.completedAt ?? a.skippedAt ?? "")), [state.workouts, state.exerciseAliases, trimmedSearch, statusFilter]);
  const pageSize = 50;
  const [requestedPage, setPage] = useState(() => initialUi.page ?? Math.floor(Math.max(0, workouts.findIndex(w => w.id === initialUi.expanded)) / pageSize));
  const page = Math.min(requestedPage, Math.max(0, Math.ceil(workouts.length / pageSize) - 1));
  const historyStart = useRef<HTMLDivElement>(null);
  const pendingExistingScroll = useRef<string | null>(null);
  useEffect(() => {
    if (!existingWorkoutRequest) return;
    const ordered = [...state.workouts].filter(workout => workout.status === "completed" || workout.status === "skipped").sort((a, b) => b.date.localeCompare(a.date) || (b.completedAt ?? b.skippedAt ?? "").localeCompare(a.completedAt ?? a.skippedAt ?? ""));
    const index = ordered.findIndex(workout => workout.id === existingWorkoutRequest);
    if (index < 0) return;
    pendingExistingScroll.current = existingWorkoutRequest;
    // A one-shot navigation request synchronizes the destination filters/page.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearch(""); setSearchOpen(false); setStatusFilter("all"); setExpanded(existingWorkoutRequest); setPage(Math.floor(index / pageSize));
    onExistingWorkoutOpened?.();
  }, [existingWorkoutRequest, onExistingWorkoutOpened, state.workouts]);
  useEffect(() => {
    if (!expanded || pendingExistingScroll.current !== expanded) return;
    const card = document.getElementById(`history-${expanded}`);
    if (!card) return;
    pendingExistingScroll.current = null;
    card.scrollIntoView({ block: "nearest", behavior: "instant" });
    card.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [expanded, page, existingWorkoutRequest]);
  const prevDemoActiveRef = useRef(demoActive);
  const skipNextPersistRef = useRef(false);
  useEffect(() => {
    if (prevDemoActiveRef.current === demoActive) return;
    prevDemoActiveRef.current = demoActive;
    if (demoActive) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearch(""); setSearchOpen(false); setStatusFilter("all"); setExpanded(null); setPage(0);
    } else {
      skipNextPersistRef.current = true;
      const restored = savedHistoryUi();
      setSearch(restored.search); setSearchOpen(Boolean(restored.search)); setStatusFilter(restored.filter); setExpanded(restored.expanded); setPage(restored.page ?? 0);
    }
  }, [demoActive]);
  useEffect(() => {
    if (demoActive) return;
    if (skipNextPersistRef.current) {
      skipNextPersistRef.current = false;
      return;
    }
    try { sessionStorage.setItem(historyUiKey, JSON.stringify({ search, filter: statusFilter, expanded, page })); } catch { /* Optional view memory. */ }
  }, [search, statusFilter, expanded, page, demoActive]);
  const turnPage = (next: number) => { setPage(next); historyStart.current?.scrollIntoView({ block: "start", behavior: "instant" }); };
  const weeks = useMemo(() => {
    const groups: { monday: string; items: WorkoutSession[] }[] = [];
    for (const workout of workouts.slice(page * pageSize, (page + 1) * pageSize)) {
      const monday = mondayOf(workout.date);
      const last = groups.at(-1);
      if (last?.monday === monday) last.items.push(workout); else groups.push({ monday, items: [workout] });
    }
    return groups;
  }, [workouts, page]);
  // A week split over two pages still says its whole count.
  const weekTotals = useMemo(() => {
    const totals = new Map<string, { done: number; skipped: number }>();
    for (const workout of workouts) {
      const monday = mondayOf(workout.date), week = totals.get(monday) ?? { done: 0, skipped: 0 };
      if (workout.status === "skipped" || isWorkoutFullySkipped(workout)) week.skipped += 1; else week.done += 1;
      totals.set(monday, week);
    }
    return totals;
  }, [workouts]);
  const pageControls = workouts.length > pageSize ? <nav aria-label="History pages" className="flex flex-wrap items-center gap-3"><Button variant="outline" disabled={page === 0} onClick={() => turnPage(page - 1)}>Previous 50</Button><p role="status" aria-live="polite" className="text-sm text-white/65">Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, workouts.length)} of {workouts.length}</p><Button variant="outline" disabled={(page + 1) * pageSize >= workouts.length} onClick={() => turnPage(page + 1)}>Next 50</Button></nav> : null;
  const prWorkoutIds = useMemo(() => allWorkoutPersonalRecordIds(state), [state]);

  return (
    <div className="page-stack">
      {state.settings.firstWorkoutNote === "show" && <FirstWorkoutNote onDismiss={onDismissFirstNote} />}
      <section className="topline"><h1>History</h1><Button type="button" size="icon" variant="ghost" aria-label={searchOpen ? "Close search" : "Search history"} aria-expanded={searchOpen} onClick={() => { if (searchOpen) { setSearch(""); setPage(0); } setSearchOpen(!searchOpen); }} className="size-11 rounded-full bg-white/[0.07] text-white">{searchOpen ? <X /> : <Search />}</Button></section>
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent onOpenAutoFocus={(event) => { event.preventDefault(); exportTitleRef.current?.focus(); }} onCloseAutoFocus={(event) => { event.preventDefault(); historyOptionsRef.current?.focus(); }} className="flex max-h-[85dvh] max-w-[calc(100vw-2rem)] flex-col overflow-hidden border-white/10 bg-[#151713] p-0 text-white sm:max-w-lg">
          <DialogHeader className="shrink-0 border-b border-white/8 p-5 pb-4"><DialogTitle ref={exportTitleRef} tabIndex={-1} className="outline-none">Completed training history</DialogTitle><DialogDescription className="text-white/60">Every completed set and activity, grouped by date. No skipped plans or notes. This text is for reading and saving; a backup file from Settings is needed to restore the log.</DialogDescription></DialogHeader>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="field-label block min-w-0">From<Input type="date" value={exportFrom} onChange={(event) => setExportFrom(event.target.value)} className="mt-1 w-full min-w-0 max-w-full box-border border-white/10 bg-black/20 text-left [color-scheme:dark]" /></label>
              <label className="field-label block min-w-0">To<Input type="date" value={exportTo} onChange={(event) => setExportTo(event.target.value)} className="mt-1 w-full min-w-0 max-w-full box-border border-white/10 bg-black/20 text-left [color-scheme:dark]" /></label>
              <ListPicker label="Exercise" value={exportExercise} groups={[{ items: [{ value: "", label: "All exercises" }, ...exportExercises.map((name) => ({ value: name, label: name }))] }]} onChange={setExportExercise} />
            </div>
            {exportRangeInvalid && <p role="alert" className="text-sm text-amber-200">“From” date must be on or before “To” date.</p>}
            <pre tabIndex={0} aria-label="Text to share" className="max-h-[40dvh] overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-black/20 p-3 text-xs leading-5 text-white/75">{exportText}</pre>
          </div>
          <DialogFooter className="shrink-0 gap-2 border-t border-white/8 p-5 sm:gap-2"><Button disabled={exportRangeInvalid} variant="outline" className="border-white/10 bg-transparent text-white" onClick={async () => { if (await copyText(exportText)) toast.success("History copied"); else toast.error("Could not copy. Select the history text and copy it manually."); }}><Copy /> Copy text</Button><Button disabled={exportRangeInvalid} className="bg-[var(--lime)] font-bold text-[#11140d] hover:bg-[var(--lime)]/90" onClick={() => downloadText(exportText, `coach-loop-history-${today}.txt`, "text/plain;charset=utf-8")}><Download /> Download .txt</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      {searchOpen && <Input ref={searchRef} aria-label="Search workouts or exercises" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Workout or exercise name" className="h-12 border-0 bg-white/[0.07] px-4 text-base" />}
      <div ref={historyStart} className="history-filters choice-chips" role="group" aria-label="Filter history">{FILTERS.map(([value, label]) => <button key={value} type="button" aria-pressed={statusFilter === value} onClick={() => { setStatusFilter(value); setPage(0); }}>{label}</button>)}</div>
      {shareWorkout && <Suspense fallback={null}><ShareCardDialog state={state} workout={shareWorkout} onClose={() => setShareWorkout(null)} /></Suspense>}
      {workouts.length ? (
        <div className="history-weeks">
          {weeks.map((week) => <section key={week.monday} aria-label={weekHeading(week.monday, today)}>
          <h2 className="today-heading">{weekHeading(week.monday, today)} · {weekCount(weekTotals.get(week.monday) ?? { done: week.items.length, skipped: 0 })}</h2>
          <div className="history-week">
          {week.items.map((workout) => {
            const isOpen = expanded === workout.id;
            const hasPr = prWorkoutIds.has(workout.id);
            const displayTitle = workoutDisplayTitle(workout);
            const canShare = workout.status === "completed" && !isWorkoutFullySkipped(workout) && hasDoneWork(workout);
            const sameDay = state.workouts.filter((w) => w.date === workout.date && w.status === "completed");
            const compliance = workoutComplianceSummary(workout, sameDay);
            return (
              <article key={workout.id} id={`history-${workout.id}`} className={`history-card${canShare ? " has-share" : ""}`}>
                <button type="button" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : workout.id)} className="flex w-full items-center gap-3 text-left">
                  <span className="history-day" aria-hidden="true"><b>{Number(workout.date.slice(8))}</b><small>{new Date(`${workout.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "short" })}</small></span>
                  <div className="min-w-0 flex-1">
                    <span className="sr-only">{formatDate(workout.date)}. </span>
                    <p className="history-title">{displayTitle}{hasPr && <> <span className="history-pr">PR</span></>}</p>
                    <p className="history-line">{workout.status === "skipped" || isWorkoutFullySkipped(workout) ? (workout.skipReason ? `Skipped · ${skipReasonText(workout.skipReason)}` : /skipped/i.test(summarizeWorkout(workout)) ? summarizeWorkout(workout) : "Skipped") : historyLine(workout)}</p>
                  </div>
                  {isOpen ? <ChevronUp className="size-4 text-white/60" /> : <ChevronDown className="size-4 text-white/60" />}
                </button>
                {canShare && <Button type="button" size="icon" variant="ghost" aria-label={`Share card for ${displayTitle}`} onClick={() => setShareWorkout(workout)} className="history-share"><Share /></Button>}
                {isOpen && (
                  <div className="history-open" onClick={(e) => e.stopPropagation()}>
                    <div className="history-actions" onClick={(e) => e.stopPropagation()}>
                      {workout.status === "skipped" ? (
                        <>
                          <Button size="sm" variant="outline" disabled={committing} onClick={() => onReplan(workout.id)} className="border-white/10 bg-transparent text-white"><Redo2 /> Replan</Button>
                          {onUpdateWorkout && <Button size="sm" variant="outline" onClick={(e) => { dateEditReturnFocus.current = e.currentTarget; setDateEditWorkout(workout); }} className="border-white/10 bg-transparent text-white"><Calendar /> Change date</Button>}
                        </>
                      ) : isWorkoutFullySkipped(workout) ? (
                        <>
                          <Button size="sm" variant="outline" onClick={() => onEdit(workout.id)} className="border-white/10 bg-transparent text-white"><SquarePen /> Edit</Button>
                          <Button size="sm" variant="outline" disabled={committing} onClick={() => onReplan(workout.id)} className="border-white/10 bg-transparent text-white"><Redo2 /> Replan</Button>
                        </>
                      ) : (
                        <>
                          <Button size="sm" variant="outline" onClick={() => onEdit(workout.id)} className="border-white/10 bg-transparent text-white"><SquarePen /> Edit</Button>
                          <Button size="sm" variant="outline" disabled={committing} onClick={() => onRepeat(workout.id)} className="border-white/10 bg-transparent text-white"><Redo2 /> Repeat</Button>
                        </>
                      )}
                      <DropdownMenu><DropdownMenuTrigger asChild><Button ref={node => { if (node) deleteButtons.current.set(workout.id, node); else deleteButtons.current.delete(workout.id); }} size="icon" variant="ghost" className="size-11" aria-label={`More options for ${workout.name}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" sideOffset={6} collisionPadding={16} className="border-white/10 bg-[#20231e] text-white">{onSaveTemplate && workout.status !== "skipped" && !isWorkoutFullySkipped(workout) && <DropdownMenuItem disabled={committing} onSelect={() => setPendingTemplateId(workout.id)}><Files /> Save as template</DropdownMenuItem>}{workout.status === "completed" && <DropdownMenuItem onSelect={async () => { if (await copyText(workoutToText(workout))) toast.success("Workout copied"); else toast.error("Could not copy this workout."); }}><Copy /> Copy workout</DropdownMenuItem>}{workout.status === "completed" && canSerializeFitlogV3(workout) && <DropdownMenuItem onSelect={() => void copyWorkoutFitlog(workout)}><Copy /> Copy as FITLOG</DropdownMenuItem>}<DropdownMenuItem disabled={committing} onSelect={() => setDeleteId(workout.id)} className="text-red-200"><Trash2 /> Delete</DropdownMenuItem></DropdownMenuContent></DropdownMenu>
                      <AlertDialog open={deleteId === workout.id} onOpenChange={(open) => { if (!open) setDeleteId(null); }}>
                        <AlertDialogContent onCloseAutoFocus={(event) => { event.preventDefault(); const btn = deleteButtons.current.get(workout.id); if (btn?.isConnected) btn.focus(); else historyOptionsRef.current?.focus(); }} className="border-white/10 bg-[#171916] text-white"><AlertDialogHeader><AlertDialogTitle>Delete this workout?</AlertDialogTitle><AlertDialogDescription className="text-white/60">It will be removed from history and future coach exports.</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel className="border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel><AlertDialogAction variant="destructive" disabled={committing} onClick={() => onDelete(workout.id)}>Delete</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
                      </AlertDialog>
                    </div>
                    {(compliance.badge || compliance.sessionOrdinal) && <p className="history-plan" data-v156="compliance-badge"><strong>{[compliance.badge, compliance.sessionOrdinal && `${compliance.sessionOrdinal} that day`].filter(Boolean).join(" · ")}</strong>{compliance.detail ? ` · ${compliance.detail}` : ""}</p>}
                    {workout.status === "skipped" ? (
                      <div className="rounded-xl border border-amber-300/10 bg-amber-300/[0.035] p-4 text-sm leading-6 text-white/58">
                        <strong className="text-amber-200/80">Reason recorded</strong>
                        <p className="mt-1">{skipReasonText(workout.skipReason) || "No reason recorded."}</p>
                      </div>
                    ) : <HistoryWorkoutDetails workout={workout} unit={state.settings.defaultUnit} state={state} />}
                  </div>
                )}
              </article>
            );
          })}
          </div>
          </section>)}
        </div>
      ) : (
        <><EmptyPanel icon={History} title={trimmedSearch ? "No matching sessions" : statusFilter !== "all" && hasAnyHistory ? NONE_IN_FILTER[statusFilter] : "Your history starts here"} text={trimmedSearch ? "Try a different exercise or workout name." : statusFilter !== "all" && hasAnyHistory ? "Your other workouts are under All." : "Complete a workout and it will become available for search, review, editing, and copying into your AI chat."} />
        {statusFilter !== "all" && hasAnyHistory && <button type="button" className="start-second" onClick={() => { setStatusFilter("all"); setPage(0); }}>Show all workouts</button>}</>
      )}
      {dateEditWorkout && onUpdateWorkout && (
        <WorkoutDateDialog
          workout={dateEditWorkout}
          open={Boolean(dateEditWorkout)}
          onOpenChange={(open) => { if (!open) setDateEditWorkout(null); }}
          onUpdate={(updated) => { onUpdateWorkout(updated); setDateEditWorkout(null); }}
          returnFocus={dateEditReturnFocus}
        />
      )}
      {pendingTemplateId && onSaveTemplate && (() => {
        const templateWorkout = state.workouts.find((item) => item.id === pendingTemplateId);
        if (!templateWorkout) return null;
        return (
          <AlertDialog open={Boolean(pendingTemplateId)} onOpenChange={(nextOpen) => { if (!nextOpen) setPendingTemplateId(null); }}>
            <AlertDialogContent className="border-white/10 bg-[#191b18] text-white">
              <AlertDialogHeader>
                <AlertDialogTitle>Save as template?</AlertDialogTitle>
                <AlertDialogDescription className="text-white/65">
                  Creates a reusable workout template from “{templateWorkout.name}” without affecting this history entry.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="border-white/10 bg-transparent text-white">Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={() => { onSaveTemplate(templateWorkout.id); setPendingTemplateId(null); }} className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90">
                  Save template
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        );
      })()}
      {pageControls}
      <Button ref={historyOptionsRef} type="button" size="sm" variant="outline" aria-label="Export history" disabled={demoActive || !state.workouts.some((workout) => workout.status === "completed")} title={demoActive ? "Export history is off in demo mode" : !state.workouts.some((workout) => workout.status === "completed") ? "Log at least one completed workout to export" : undefined} onClick={() => setExportOpen(true)} className="min-h-11 self-center border-0 bg-transparent text-white/70"><Download /> Export history</Button>
    </div>
  );
}
