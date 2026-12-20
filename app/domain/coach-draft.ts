import { currentCoachCheckIn, DEFAULT_COACH_BRIEF_SECTIONS, localDate, type CoachBriefSections, type CoachOptions, type TrainingState } from "./training-types";

export const COACH_BRIEF_SECTION_ITEMS: ReadonlyArray<{ key: keyof CoachBriefSections; label: string }> = [
  { key: "goals", label: "Goals" },
  { key: "recentTraining", label: "Recent training" },
  { key: "restrictions", label: "Current restrictions" },
  { key: "bodyweight", label: "Bodyweight" },
  { key: "waist", label: "Waist / measurements" },
  { key: "workoutNotes", label: "Saved workout notes" },
  { key: "coachCues", label: "Coach cues" },
  { key: "profileAndPrs", label: "Long-term profile & PRs" },
  { key: "futureSchedule", label: "Future schedule" },
];

export const COACH_DRAFT_STORAGE_KEY = "coach-loop-coach-draft";

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface CoachDraft {
  date: string;
  mode?: "new" | "continue";
  energy: string | null;
  days: CoachOptions["days"];
  since: string | null;
  sinceAt: string | null;
  emphasis: string;
  request: string;
  sleep: string | null;
  soreness: string | null;
  restrictions: string | null;
  schedule: string | null;
  equipment?: string;
  timeAvailable?: string;
  planKind: "single" | "multi_day" | "templates";
  planCount: number;
  planSchedule: string;
  templateStyle: string;
  templateDuration: string;
  includeRecentHistory: boolean;
  includeFitlogRules?: boolean;
  includeSections: CoachBriefSections;
}

export function defaultCoachDraft(today = localDate()): CoachDraft {
  return {
    date: today,
    energy: "",
    days: 7,
    since: null,
    sinceAt: null,
    emphasis: "",
    request: "",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
    planKind: "single",
    planCount: 3,
    planSchedule: "",
    templateStyle: "",
    templateDuration: "",
    includeRecentHistory: false,
    includeSections: { ...DEFAULT_COACH_BRIEF_SECTIONS },
  };
}

function safeBrowserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadCoachDraft(today = localDate(), storage: StorageLike | null = safeBrowserStorage()): CoachDraft {
  const base = defaultCoachDraft(today);
  if (!storage) return base;
  try {
    const raw = storage.getItem(COACH_DRAFT_STORAGE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<CoachDraft> | null;
    if (!parsed || typeof parsed !== "object") return base;
    const sameDay = parsed.date === today;
    const validDays = ([0, 1, 2, 7, 14, 30, 60] as const).includes(parsed.days as CoachOptions["days"])
      ? (parsed.days as CoachOptions["days"])
      : base.days;
    const validPlanKind = parsed.planKind === "multi_day" || parsed.planKind === "templates" ? parsed.planKind : "single";
    const validMode = parsed.mode === "new" || parsed.mode === "continue" ? parsed.mode : undefined;
    return {
      ...base,
      date: today,
      ...(validMode ? { mode: validMode } : {}),
      // Daily readiness fields auto-expire when local calendar day changes.
      energy: sameDay && (parsed.energy === null || typeof parsed.energy === "string") ? parsed.energy : "",
      sleep: sameDay && (parsed.sleep === null || typeof parsed.sleep === "string") ? parsed.sleep : "",
      soreness: sameDay && (parsed.soreness === null || typeof parsed.soreness === "string") ? parsed.soreness : "",
      restrictions: sameDay && (parsed.restrictions === null || typeof parsed.restrictions === "string") ? parsed.restrictions : "",
      schedule: sameDay && (parsed.schedule === null || typeof parsed.schedule === "string") ? parsed.schedule : "",
      days: validDays,
      since: typeof parsed.since === "string" ? parsed.since : null,
      sinceAt: typeof parsed.sinceAt === "string" ? parsed.sinceAt : null,
      emphasis: typeof parsed.emphasis === "string" ? parsed.emphasis : "",
      request: typeof parsed.request === "string" ? parsed.request : "",
      ...(typeof parsed.equipment === "string" ? { equipment: parsed.equipment } : {}),
      ...(typeof parsed.timeAvailable === "string" ? { timeAvailable: parsed.timeAvailable } : {}),
      planKind: validPlanKind,
      planCount: typeof parsed.planCount === "number" && Number.isFinite(parsed.planCount) ? parsed.planCount : base.planCount,
      planSchedule: typeof parsed.planSchedule === "string" ? parsed.planSchedule : "",
      templateStyle: typeof parsed.templateStyle === "string" ? parsed.templateStyle : "",
      templateDuration: typeof parsed.templateDuration === "string" ? parsed.templateDuration : "",
      includeRecentHistory: Boolean(parsed.includeRecentHistory),
      ...(typeof parsed.includeFitlogRules === "boolean" ? { includeFitlogRules: parsed.includeFitlogRules } : {}),
      includeSections: {
        ...DEFAULT_COACH_BRIEF_SECTIONS,
        ...(parsed.includeSections && typeof parsed.includeSections === "object"
          ? Object.fromEntries(
              (Object.keys(DEFAULT_COACH_BRIEF_SECTIONS) as Array<keyof CoachBriefSections>)
                .filter((k) => typeof (parsed.includeSections as unknown as Record<string, unknown>)[k] === "boolean")
                .map((k) => [k, Boolean((parsed.includeSections as unknown as Record<string, unknown>)[k])]),
            )
          : {}),
      },
    };
  } catch {
    return base;
  }
}

export function saveCoachDraft(
  draft: CoachDraft,
  today = localDate(),
  storage: StorageLike | null = safeBrowserStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(COACH_DRAFT_STORAGE_KEY, JSON.stringify({ ...draft, date: today }));
  } catch {
    /* Optional draft persistence; ignore quota/storage errors. */
  }
}

export function clearCoachDraft(
  today = localDate(),
  storage: StorageLike | null = safeBrowserStorage(),
  previous?: CoachDraft,
): CoachDraft {
  const cleared: CoachDraft = {
    ...defaultCoachDraft(today),
    ...(previous?.equipment !== undefined ? { equipment: previous.equipment } : {}),
    ...(previous?.timeAvailable !== undefined ? { timeAvailable: previous.timeAvailable } : {}),
    ...(previous?.includeSections ? { includeSections: previous.includeSections } : {}),
    energy: null,
    sleep: null,
    soreness: null,
    restrictions: null,
    schedule: null,
  };
  if (storage) {
    saveCoachDraft(cleared, today, storage);
  }
  return cleared;
}

export function normalizeCoachDraftForDay(draft: CoachDraft, today = localDate()): CoachDraft {
  if (draft.date === today) return draft;
  return {
    ...draft,
    date: today,
    energy: "",
    sleep: "",
    soreness: "",
    restrictions: "",
    schedule: "",
  };
}

export function resolveCoachOptionsFromDraft(
  rawDraft: CoachDraft,
  state: TrainingState,
  today = localDate(),
  overrides: Partial<CoachOptions> = {},
): CoachOptions {
  const draft = normalizeCoachDraftForDay(rawDraft, today);
  const saved = currentCoachCheckIn(state.settings.coachCheckIn, today);
  const planKind = overrides.planKind ?? draft.planKind ?? "single";
  const defaultMode = planKind === "templates" ? "new" : (state.settings.lastCoachBriefAt ? "continue" : "new");
  return {
    mode: overrides.mode ?? draft.mode ?? defaultMode,
    days: overrides.days ?? draft.days,
    since: overrides.since !== undefined ? overrides.since : draft.since,
    sinceAt: overrides.sinceAt !== undefined ? overrides.sinceAt : draft.sinceAt,
    energy: overrides.energy !== undefined ? overrides.energy : (draft.energy === null ? "" : (draft.energy || saved.energy || "")),
    sleep: overrides.sleep !== undefined ? overrides.sleep : (draft.sleep === null ? "" : (draft.sleep || saved.sleep || "")),
    soreness: overrides.soreness !== undefined ? overrides.soreness : (draft.soreness === null ? "" : (draft.soreness || saved.soreness || "")),
    restrictions: overrides.restrictions !== undefined ? overrides.restrictions : (draft.restrictions === null ? "" : (draft.restrictions || saved.restrictions || "")),
    schedule: overrides.schedule !== undefined ? overrides.schedule : (draft.schedule === null ? "" : (draft.schedule || saved.schedule || "")),
    equipment: overrides.equipment !== undefined ? overrides.equipment : (draft.equipment !== undefined ? draft.equipment : (saved.equipment ?? "")),
    timeAvailable: overrides.timeAvailable !== undefined ? overrides.timeAvailable : (draft.timeAvailable !== undefined ? draft.timeAvailable : (saved.timeAvailable ?? "")),
    request: overrides.request !== undefined ? overrides.request : draft.request,
    emphasis: overrides.emphasis !== undefined ? overrides.emphasis : draft.emphasis.trim(),
    planKind,
    planCount: overrides.planCount ?? draft.planCount,
    planSchedule: overrides.planSchedule !== undefined ? overrides.planSchedule : draft.planSchedule,
    templateStyle: overrides.templateStyle !== undefined ? overrides.templateStyle : draft.templateStyle,
    templateDuration: overrides.templateDuration !== undefined ? overrides.templateDuration : draft.templateDuration,
    includeRecentHistory: overrides.includeRecentHistory ?? draft.includeRecentHistory,
    includeFitlogRules: overrides.includeFitlogRules ?? draft.includeFitlogRules ?? true,
    includeSections: { ...DEFAULT_COACH_BRIEF_SECTIONS, ...draft.includeSections, ...overrides.includeSections },
  };
}
