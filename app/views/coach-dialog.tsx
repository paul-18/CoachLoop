/* External persistence, timers, and controlled-dialog hydration intentionally update state in effects. */
"use client";
/** Every option for the summary that is copied for an AI chat. */

import { useLocalDay } from "../pwa/use-local-day";
import { Check, CirclePlus, Copy, Redo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { COACH_BRIEF_SECTION_ITEMS, resolveCoachOptionsFromDraft, type CoachDraft } from "../domain/coach-draft";
import { buildCoachPrompt } from "../interchange/coach-export";
import { DEFAULT_COACH_BRIEF_SECTIONS, localDate, currentCoachCheckIn, type CoachOptions, type TrainingState } from "../domain/training-types";
import { copyText, formatDate } from "./shared";

const initialCoachOptions = (): CoachOptions => ({
  mode: "continue",
  days: 7,
  since: null,
  sinceAt: null,
  energy: "",
  sleep: "",
  soreness: "",
  timeAvailable: "",
  equipment: "",
  restrictions: "",
  schedule: "",
  request: "",
  emphasis: "",
  planKind: "single",
  planCount: 3,
  planSchedule: "",
  templateStyle: "",
  templateDuration: "",
  includeRecentHistory: false,
});

export function CoachDialog({
  open,
  onOpenChange,
  state,
  draft,
  onDraftChange,
  onClearDraft,
  onRemember,
  onMarkSent,
  initialPlanKind = "single",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  state: TrainingState;
  draft?: CoachDraft;
  onDraftChange?: (update: CoachDraft | ((current: CoachDraft) => CoachDraft)) => void;
  onClearDraft?: () => void;
  onRemember: (checkIn: TrainingState["settings"]["coachCheckIn"]) => void;
  onMarkSent: (stampedAt?: string) => void;
  initialPlanKind?: "single" | "multi_day" | "templates";
}) {
  const [localOptions, setLocalOptions] = useState<CoachOptions>(initialCoachOptions);
  const prevInitialPlanKind = useRef(initialPlanKind);
  const prevCheckInRef = useRef(state.settings.coachCheckIn);
  const today = useLocalDay();
  const openedDay = useRef(today);
  const hasInitializedCoach = useRef(false);

  const options: CoachOptions = useMemo(
    () => (draft ? resolveCoachOptionsFromDraft(draft, state, today) : localOptions),
    [draft, state, today, localOptions],
  );
  const setOptions = (update: CoachOptions | ((current: CoachOptions) => CoachOptions)) => {
    if (onDraftChange) {
      onDraftChange((currentDraft) => {
        const currentResolved = resolveCoachOptionsFromDraft(currentDraft, state, today);
        const nextResolved = typeof update === "function" ? update(currentResolved) : update;
        return {
          ...currentDraft,
          date: today,
          mode: nextResolved.mode,
          days: nextResolved.days,
          since: nextResolved.since ?? null,
          sinceAt: nextResolved.sinceAt ?? null,
          energy: nextResolved.energy === "" && (currentDraft.energy === null || currentResolved.energy !== "") ? null : nextResolved.energy,
          sleep: nextResolved.sleep === "" && (currentDraft.sleep === null || currentResolved.sleep !== "") ? null : nextResolved.sleep,
          soreness: nextResolved.soreness === "" && (currentDraft.soreness === null || currentResolved.soreness !== "") ? null : nextResolved.soreness,
          restrictions: nextResolved.restrictions === "" && (currentDraft.restrictions === null || currentResolved.restrictions !== "") ? null : nextResolved.restrictions,
          schedule: nextResolved.schedule === "" && (currentDraft.schedule === null || currentResolved.schedule !== "") ? null : nextResolved.schedule,
          equipment: nextResolved.equipment,
          timeAvailable: nextResolved.timeAvailable,
          emphasis: nextResolved.emphasis ?? "",
          request: nextResolved.request,
          planKind: nextResolved.planKind ?? currentDraft.planKind,
          planCount: nextResolved.planCount ?? currentDraft.planCount,
          planSchedule: nextResolved.planSchedule ?? currentDraft.planSchedule,
          templateStyle: nextResolved.templateStyle ?? currentDraft.templateStyle,
          templateDuration: nextResolved.templateDuration ?? currentDraft.templateDuration,
          includeRecentHistory: nextResolved.includeRecentHistory ?? currentDraft.includeRecentHistory,
          includeFitlogRules: nextResolved.includeFitlogRules ?? currentDraft.includeFitlogRules ?? true,
          includeSections: { ...DEFAULT_COACH_BRIEF_SECTIONS, ...currentDraft.includeSections, ...nextResolved.includeSections },
        };
      });
    } else {
      setLocalOptions(update);
    }
  };

  const prompt = useMemo(() => buildCoachPrompt(state, options, today), [state, options, today]);

  useEffect(() => {
    if (draft && onDraftChange) {
      if (open && prevInitialPlanKind.current !== initialPlanKind) {
        prevInitialPlanKind.current = initialPlanKind;
        const nextKind = initialPlanKind ?? "single";
        onDraftChange((current) => ({
          ...current,
          planKind: nextKind,
          mode: nextKind === "templates"
            ? "new"
            : (state.settings.lastCoachBriefAt ? "continue" : "new"),
        }));
      } else if (!open) {
        prevInitialPlanKind.current = initialPlanKind;
      }
      return;
    }
    if (prevCheckInRef.current !== state.settings.coachCheckIn) {
      prevCheckInRef.current = state.settings.coachCheckIn;
      if (!open) hasInitializedCoach.current = false;
    }
    if (!open) {
      prevInitialPlanKind.current = initialPlanKind;
      return;
    }
    const nextKind = initialPlanKind ?? "single";
    if (hasInitializedCoach.current && openedDay.current === today) {
      if (prevInitialPlanKind.current !== initialPlanKind) {
        prevInitialPlanKind.current = initialPlanKind;
        setLocalOptions((current) => ({
          ...current,
          planKind: nextKind,
          mode: nextKind === "templates" ? "new" : (state.settings.lastCoachBriefAt ? "continue" : "new"),
          days: nextKind === "templates" ? 14 : initialCoachOptions().days,
        }));
      }
      return;
    }
    hasInitializedCoach.current = true;
    openedDay.current = today;
    prevInitialPlanKind.current = initialPlanKind;
    const saved = state.settings.coachCheckIn;
    const checkIn = currentCoachCheckIn(saved, today);
    setLocalOptions({
      ...initialCoachOptions(),
      mode: nextKind === "templates" ? "new" : (state.settings.lastCoachBriefAt ? "continue" : "new"),
      planKind: nextKind,
      planCount: 3,
      days: nextKind === "templates" ? 14 : initialCoachOptions().days,
      includeRecentHistory: false,
      energy: checkIn.energy,
      sleep: checkIn.sleep,
      soreness: checkIn.soreness,
      restrictions: checkIn.restrictions,
      schedule: checkIn.schedule,
      equipment: checkIn.equipment ?? "",
      timeAvailable: checkIn.timeAvailable ?? "",
    });
  }, [open, today, initialPlanKind, state.settings.coachCheckIn, state.settings.lastCoachBriefAt, draft, onDraftChange]);

  const field = <K extends keyof CoachOptions>(key: K, value: CoachOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }));

  const clearToday = () => {
    if (onClearDraft) {
      onClearDraft();
    } else {
      setLocalOptions((current) => ({ ...current, energy: "", sleep: "", soreness: "", restrictions: "", schedule: "", request: "", emphasis: "" }));
    }
    toast.success("Draft cleared — equipment, time, profile, goals and history kept");
  };

  const planKind = options.planKind ?? "single";
  const isTemplates = planKind === "templates";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90dvh] flex-col overflow-hidden border-white/10 bg-[#151713] p-0 text-white sm:max-w-2xl">
        <DialogHeader className="shrink-0 border-b border-white/8 p-4 pr-12 pb-3 text-left">
          <DialogTitle className="text-lg font-black tracking-[-0.035em]">Summary for your AI</DialogTitle>
          <DialogDescription className="text-xs leading-5 text-white/75">
            {isTemplates
              ? "Tailored for reusable splits: focuses on goals, benchmarks, equipment, and schedule—no daily readiness noise."
              : "Choose whether your AI already knows your background. Recorded history and FITLOG instructions are added automatically."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 min-w-0 grid-cols-2 gap-3 overflow-y-auto p-4">
          <div className="col-span-2 space-y-2.5">
            <span className="field-label">What to request</span>
            <div className="import-mode-tabs" role="group" aria-label="What to ask for">
              {([
                { value: "single", label: "Next workout" },
                { value: "multi_day", label: "Next 2–5 workouts" },
                { value: "templates", label: "Workout templates" },
              ] as const).map((choice) => {
                const active = planKind === choice.value;
                return (
                  <button
                    key={choice.value}
                    type="button"
                    aria-pressed={active}
                    className={active ? "active" : ""}
                    onClick={() => setOptions((current) => ({
                      ...current,
                      planKind: choice.value,
                      mode: choice.value === "templates"
                        ? "new"
                        : current.planKind === "templates"
                          ? (state.settings.lastCoachBriefAt ? "continue" : "new")
                          : current.mode,
                      days: choice.value === "templates" ? 14 : current.days,
                      since: choice.value === "templates" ? null : current.since,
                      sinceAt: choice.value === "templates" ? null : current.sinceAt,
                      planCount: choice.value === "multi_day"
                        ? Math.min(5, Math.max(2, current.planCount ?? 3))
                        : Math.min(5, Math.max(1, current.planCount ?? 3)),
                    }))}
                  >
                    {choice.label}
                  </button>
                );
              })}
            </div>
          </div>

          {isTemplates ? (
            <>
              <div className="col-span-2 grid gap-2.5 rounded-xl border border-white/10 bg-black/20 p-3 sm:grid-cols-3">
                <label className="field-label">
                  How many templates
                  <NativeSelect
                    value={String(Math.min(5, Math.max(1, options.planCount ?? 3)))}
                    onChange={(event) => field("planCount", Number(event.target.value))}
                    className="mt-1.5 w-full border-white/10 bg-[#151713] text-white"
                  >
                    <NativeSelectOption value="1">1 template</NativeSelectOption>
                    <NativeSelectOption value="2">2 templates</NativeSelectOption>
                    <NativeSelectOption value="3">3 templates (PPL / Split)</NativeSelectOption>
                    <NativeSelectOption value="4">4 templates (Upper/Lower)</NativeSelectOption>
                    <NativeSelectOption value="5">5 templates</NativeSelectOption>
                  </NativeSelect>
                </label>
                <label className="field-label">
                  Split / routine style
                  <Input
                    value={options.templateStyle ?? ""}
                    onChange={(event) => field("templateStyle", event.target.value)}
                    placeholder="Push / Pull / Legs, Upper / Lower…"
                    className="mt-1.5 border-white/10 bg-[#151713]"
                  />
                </label>
                <label className="field-label">
                  Session length
                  <Input
                    value={options.templateDuration ?? ""}
                    onChange={(event) => field("templateDuration", event.target.value)}
                    placeholder="45–60 min"
                    className="mt-1.5 border-white/10 bg-[#151713]"
                  />
                </label>
              </div>
              <label className="field-label col-span-2 sm:col-span-1">
                Equipment available
                <Input
                  value={options.equipment}
                  onChange={(event) => field("equipment", event.target.value)}
                  placeholder="Full gym, dumbbells + bench…"
                  className="mt-1.5 border-white/10 bg-black/20"
                />
              </label>
              <label className="field-label col-span-2 sm:col-span-1">
                Injuries or constraints
                <Input
                  value={options.restrictions}
                  onChange={(event) => field("restrictions", event.target.value)}
                  placeholder="None, avoid overhead press…"
                  className="mt-1.5 border-white/10 bg-black/20"
                />
              </label>
              <label className="field-label min-w-0 col-span-2">
                Focus & priorities for these templates
                <Textarea
                  value={options.emphasis ?? ""}
                  onChange={(event) => field("emphasis", event.target.value)}
                  placeholder="Target muscle priorities, favorite lifts, rep ranges, or progression style…"
                  className="mt-1.5 min-h-20 border-white/10 bg-black/20"
                />
              </label>
              <label className="col-span-2 flex min-h-11 cursor-pointer items-center gap-2.5 text-xs font-semibold text-white/85">
                <Checkbox
                  checked={Boolean(options.includeRecentHistory)}
                  onCheckedChange={(checked) => {
                    const enabled = Boolean(checked);
                    setOptions((current) => ({
                      ...current,
                      includeRecentHistory: enabled,
                      days: enabled ? 14 : current.days,
                      since: enabled ? null : current.since,
                      sinceAt: enabled ? null : current.sinceAt,
                    }));
                  }}
                />
                <span>Include recent 14-day training log (optional)</span>
              </label>
            </>
          ) : (
            <>
              <div className="coach-mode-picker col-span-2" aria-label="Chat context">
                <button type="button" aria-pressed={options.mode === "continue"} className={options.mode === "continue" ? "active" : ""} onClick={() => field("mode", "continue")}>
                  <Redo2 />
                  <span><strong>Continue existing chat</strong><small>Recent log and readiness</small></span>
                </button>
                <button type="button" aria-pressed={options.mode === "new"} className={options.mode === "new" ? "active" : ""} onClick={() => field("mode", "new")}>
                  <CirclePlus />
                  <span><strong>Start a new chat</strong><small>Full athlete profile plus recent log</small></span>
                </button>
              </div>
              {planKind === "multi_day" && (
                <div className="col-span-2 grid gap-2.5 rounded-xl border border-white/10 bg-black/20 p-3 sm:grid-cols-2">
                  <label className="field-label">
                    How many workouts
                    <NativeSelect
                      value={String(Math.min(5, Math.max(2, options.planCount ?? 3)))}
                      onChange={(event) => field("planCount", Number(event.target.value))}
                      className="mt-1.5 w-full border-white/10 bg-[#151713] text-white"
                    >
                      <NativeSelectOption value="2">Next 2 workouts</NativeSelectOption>
                      <NativeSelectOption value="3">Next 3 workouts</NativeSelectOption>
                      <NativeSelectOption value="4">Next 4 workouts</NativeSelectOption>
                      <NativeSelectOption value="5">Next 5 workouts</NativeSelectOption>
                    </NativeSelect>
                  </label>
                  <label className="field-label">
                    Target schedule / days
                    <Input
                      value={options.planSchedule ?? ""}
                      onChange={(event) => field("planSchedule", event.target.value)}
                      placeholder="Mon / Wed / Fri starting tomorrow"
                      className="mt-1.5 border-white/10 bg-[#151713]"
                    />
                  </label>
                </div>
              )}
              <label className="field-label col-span-2 sm:col-span-1">
                Equipment
                <Input value={options.equipment} onChange={(event) => field("equipment", event.target.value)} placeholder="Full gym" className="mt-1.5 border-white/10 bg-black/20" />
              </label>
              <label className="field-label col-span-2 sm:col-span-1">
                Time available
                <Input value={options.timeAvailable} onChange={(event) => field("timeAvailable", event.target.value)} placeholder="60 minutes" className="mt-1.5 border-white/10 bg-black/20" />
              </label>
              <label className="field-label min-w-0 col-span-2">
                Anything to emphasize?
                <Textarea value={options.emphasis ?? ""} onChange={(event) => field("emphasis", event.target.value)} placeholder="Goals, preferences, changes since your last chat, or custom request…" className="mt-1.5 min-h-20 border-white/10 bg-black/20" />
              </label>
              <details className="col-span-2 rounded-xl border border-white/10 bg-black/15 p-3">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/85">
                  <span>Today’s readiness & context</span>
                </summary>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <div className="col-span-2 flex justify-end">
                    <Button type="button" variant="outline" size="sm" onClick={clearToday} className="min-h-11 px-3 text-xs text-white/80 hover:text-white">Clear draft</Button>
                  </div>
                  <label className="field-label">
                    Energy (1–10)
                    <Input
                      inputMode="decimal"
                      value={options.energy}
                      placeholder="1–10"
                      onChange={(event) => field("energy", event.target.value)}
                      className="mt-1.5 border-white/10 bg-black/20"
                    />
                  </label>
                  <label className="field-label">
                    Sleep last night
                    <Input
                      value={options.sleep}
                      onChange={(event) => field("sleep", event.target.value)}
                      placeholder="7 hrs, good…"
                      className="mt-1.5 border-white/10 bg-black/20"
                    />
                  </label>
                  <label className="field-label">
                    Soreness
                    <Input
                      value={options.soreness}
                      onChange={(event) => field("soreness", event.target.value)}
                      placeholder="Low, legs 4/10…"
                      className="mt-1.5 border-white/10 bg-black/20"
                    />
                  </label>
                  <label className="field-label">
                    Restrictions
                    <Input
                      value={options.restrictions}
                      onChange={(event) => field("restrictions", event.target.value)}
                      placeholder="None, shoulder 3/10…"
                      className="mt-1.5 border-white/10 bg-black/20"
                    />
                  </label>
                  <label className="field-label min-w-0 col-span-2">
                    Mandatory PT / next 48 hours
                    <Input
                      value={options.schedule}
                      onChange={(event) => field("schedule", event.target.value)}
                      placeholder="Circuit this morning; 50 lb ruck tomorrow…"
                      className="mt-1.5 min-w-0 max-w-full border-white/10 bg-black/20"
                    />
                  </label>
                </div>
              </details>
              <details className="col-span-2 rounded-xl border border-white/8 bg-black/15 p-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-xs font-bold text-white/85">More options</summary>
                <div className="mt-3 grid gap-3">
                  <label className="field-label">
                    Training history
                    <NativeSelect
                      value={options.days}
                      onChange={(event) => setOptions((current) => ({ ...current, days: Number(event.target.value) as CoachOptions["days"], since: null, sinceAt: null }))}
                      className="mt-1.5 w-full border-white/10 bg-black/20 text-white"
                    >
                      <NativeSelectOption value="0">Latest completed session</NativeSelectOption>
                      <NativeSelectOption value="1">Last 1 day</NativeSelectOption>
                      <NativeSelectOption value="2">Last 2 days</NativeSelectOption>
                      <NativeSelectOption value="7">Last 7 days</NativeSelectOption>
                      <NativeSelectOption value="14">Last 14 days</NativeSelectOption>
                      <NativeSelectOption value="30">Last 30 days</NativeSelectOption>
                      <NativeSelectOption value="60">Last 60 days</NativeSelectOption>
                    </NativeSelect>
                    {state.settings.lastCoachBriefAt && <button type="button" aria-pressed={Boolean(options.since)} onClick={() => setOptions((current) => current.since ? { ...current, since: null, sinceAt: null } : { ...current, since: state.settings.lastCoachBriefAt ? localDate(new Date(state.settings.lastCoachBriefAt)) : null, sinceAt: state.settings.lastCoachBriefAt })} className={options.since ? "mt-1.5 inline-flex min-h-11 items-center text-left text-xs font-bold text-[var(--lime)]" : "mt-1.5 inline-flex min-h-11 items-center text-left text-xs font-semibold text-white/75 hover:text-white"}>Use only sessions since your last summary ({formatDate(localDate(new Date(state.settings.lastCoachBriefAt)))})</button>}
                  </label>
                  <label className="field-label">What should your AI do?<Textarea value={options.request} onChange={(event) => field("request", event.target.value)} placeholder={planKind === "multi_day" ? "Plan my next 2–5 workouts based on my recent training, recovery, and goals." : "Recommend my next workout based on my recent training, recovery, and goals."} className="mt-1.5 min-h-16 border-white/10 bg-black/20" /></label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onRemember({ date: localDate(), energy: options.energy, sleep: options.sleep, soreness: options.soreness, restrictions: options.restrictions, schedule: options.schedule, equipment: options.equipment, timeAvailable: options.timeAvailable });
                      const stampedAt = new Date().toISOString();
                      onMarkSent(stampedAt);
                      if (options.since) {
                        setOptions((current) => ({ ...current, since: localDate(new Date(stampedAt)), sinceAt: stampedAt }));
                      }
                      toast.success("Marked as sent — the next summary can start from here");
                    }}
                    className="min-h-11 justify-start border-white/10 bg-transparent text-white hover:bg-white/8"
                  >
                    <Check /> Mark sent without copying
                  </Button>
                </div>
              </details>
            </>
          )}
          <details className="col-span-2 rounded-xl border border-white/8 bg-black/15 p-3">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/85">
              <span>What is included</span>
              <span className="text-white/55">
                {COACH_BRIEF_SECTION_ITEMS.filter(({ key }) => (options.includeSections ?? DEFAULT_COACH_BRIEF_SECTIONS)[key]).length}/{COACH_BRIEF_SECTION_ITEMS.length} · {(options.includeSections ?? DEFAULT_COACH_BRIEF_SECTIONS).coachCues ? "includes coach cues" : "omits coach cues"}
              </span>
            </summary>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {COACH_BRIEF_SECTION_ITEMS.map(({ key, label }) => {
                const sections = { ...DEFAULT_COACH_BRIEF_SECTIONS, ...options.includeSections };
                return (
                  <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-white/85">
                    <Checkbox
                      checked={sections[key]}
                      onCheckedChange={(checked) => field("includeSections", { ...sections, [key]: Boolean(checked) })}
                    />
                    <span>{label}</span>
                  </label>
                );
              })}
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-white/85 sm:col-span-2">
                <Checkbox
                  checked={options.includeFitlogRules !== false}
                  onCheckedChange={(checked) => field("includeFitlogRules", Boolean(checked))}
                />
                <span>Include FITLOG format rules</span>
              </label>
            </div>
          </details>
          <details className="col-span-2 min-w-0 max-w-full rounded-xl border border-white/8 bg-black/15 p-3">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/85">
              <span>Preview exact text</span>
              <span className="tabular-nums text-white/55">{prompt.length.toLocaleString()} chars</span>
            </summary>
            <p className="mt-2 text-xs text-white/60">Includes selected context &amp; saved workout notes — {(options.includeSections ?? DEFAULT_COACH_BRIEF_SECTIONS).coachCues ? "includes coach cues" : "omits coach cues"}.</p>
            <pre className="mt-2 max-h-56 max-w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere] touch-pan-y text-xs leading-5 text-white/80">{prompt}</pre>
          </details>
        </div>
        <DialogFooter className="shrink-0 border-t border-white/8 p-4 sm:p-5">
          <Button
            onClick={async () => {
              if (await copyText(prompt)) {
                if (!isTemplates) {
                  onRemember({ date: localDate(), energy: options.energy, sleep: options.sleep, soreness: options.soreness, restrictions: options.restrictions, schedule: options.schedule, equipment: options.equipment, timeAvailable: options.timeAvailable });
                }
                const stampedAt = new Date().toISOString();
                if (!isTemplates) onMarkSent(stampedAt);
                setOptions((current) => ({
                  ...current,
                  emphasis: "",
                  request: "",
                  ...(current.since ? { since: localDate(new Date(stampedAt)), sinceAt: stampedAt } : {}),
                }));
                toast.success("Copied. Paste it into your AI chat");
                onOpenChange(false);
              } else {
                toast.error("Could not copy the summary. Use Preview exact text to select and copy it.");
              }
            }}
            className="bg-[var(--lime)] font-black text-[#11140d] hover:bg-[var(--lime)]/90"
          >
            <Copy /> {isTemplates ? "Copy template request" : options.mode === "new" ? "Copy full context" : "Copy recent update"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
