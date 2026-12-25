"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Clipboard, Copy, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SwitchRow } from "./settings-parts";
import { COACH_BRIEF_SECTION_ITEMS, clearCoachDraft, defaultCoachDraft, loadCoachDraft, normalizeCoachDraftForDay, resolveCoachOptionsFromDraft, saveCoachDraft, type CoachDraft } from "../domain/coach-draft";
import { buildCoachPrompt, buildQuickTrainingExtract, NEW_COACH_PROFILE_PARAGRAPH, type QuickTrainingRange } from "../interchange/coach-export";
import { exampleFitlogV3, FITLOG_V3_INSTRUCTIONS } from "../interchange/fitlog";
import { localDate, type AppSettings, type CoachCheckIn, type TrainingState } from "../domain/training-types";
import { ChoiceChips } from "./choice-chips";
import { copyText, countLabel } from "./shared";
import { goalListKey } from "./goal-examples";
import { GymPicker } from "./gym-picker";

const RESULT_RANGES: ReadonlyArray<readonly [QuickTrainingRange, string]> = [["last", "Last workout"], ["today", "Today"], ["two-days", "2 days"], ["seven-days", "7 days"], ["fourteen-days", "14 days"], ["thirty-days", "30 days"], ["sixty-days", "60 days"]];

export function CoachView({
  state,
  demoActive = false,
  draft,
  onDraftChange,
  onClearDraft,
  onBuild,
  onImport,
  onEditGoals,
  onEditProfile,
  onMarkSent,
  onRememberCheckIn,
  onGymChange,
}: {
  state: TrainingState;
  demoActive?: boolean;
  draft?: CoachDraft;
  onDraftChange?: (update: CoachDraft | ((current: CoachDraft) => CoachDraft)) => void;
  onClearDraft?: () => void;
  onBuild: (kind?: "single" | "multi_day" | "templates") => void;
  onImport: () => void;
  onEditGoals?: () => void;
  onEditProfile?: () => void;
  onMarkSent?: (stampedAt?: string) => void;
  onRememberCheckIn?: (checkIn: CoachCheckIn) => void;
  onGymChange?: (update: (settings: AppSettings) => AppSettings) => void;
}) {
  const [range, setRange] = useState<QuickTrainingRange>("last");
  const [localDraft, setLocalDraft] = useState<CoachDraft>(() => (demoActive ? defaultCoachDraft() : loadCoachDraft()));
  const activeDraft = draft ?? localDraft;
  const setDraft = onDraftChange ?? ((update: CoachDraft | ((current: CoachDraft) => CoachDraft)) => {
    setLocalDraft((current) => {
      const today = localDate();
      const normalized = normalizeCoachDraftForDay(current, today);
      const next = typeof update === "function" ? update(normalized) : update;
      const stamped = { ...next, date: today };
      if (!demoActive) saveCoachDraft(stamped, today);
      return stamped;
    });
  });
  const handleClearDraft = () => {
    if (onClearDraft) {
      onClearDraft();
    } else {
      const today = localDate();
      setLocalDraft(demoActive ? defaultCoachDraft(today) : clearCoachDraft(today));
    }
    toast.success("Draft cleared — equipment, time, profile, goals and history kept");
  };
  const [kind, setKind] = useState<"single" | "multi_day" | "results">("single");
  const planCount = Math.min(5, Math.max(2, Math.round(activeDraft.planCount ?? 3)));
  const quickDays: 7 | 14 = activeDraft.days === 14 ? 14 : 7;
  const setQuickDays = (days: 7 | 14) => setDraft((current) => ({ ...current, days, since: null, sinceAt: null }));
  const resolvedQuick = resolveCoachOptionsFromDraft(activeDraft, state, localDate(), {
    planKind: "single",
    days: quickDays,
    emphasis: activeDraft.emphasis.trim(),
  });
  const quickEnergy = resolvedQuick.energy;
  const setQuickEnergy = (energy: string | null) => setDraft((current) => ({ ...current, energy }));
  const quickNote = activeDraft.emphasis;
  const setQuickNote = (emphasis: string) => setDraft((current) => ({ ...current, emphasis }));
  useEffect(() => {
    if (draft || demoActive) return;
    const today = localDate();
    const current = loadCoachDraft(today);
    if (current.energy !== localDraft.energy) {
      saveCoachDraft({ ...current, energy: localDraft.energy }, today);
    }
  }, [draft, demoActive, localDraft.energy]);
  const [manualCopy, setManualCopy] = useState<{ title: string; text: string } | null>(null);
  const copy = async (content: string, success: string) => {
    if (await copyText(content)) {
      toast.success(success);
      return true;
    } else {
      setManualCopy({ title: "Copy this text", text: content });
      toast.error("Automatic copy was blocked. Select the text to copy it.");
      return false;
    }
  };
  const hasGoals = state.goals.some(goal => goal.trim());
  const hasProfile = Boolean(state.coachProfile.trim());
  const quickPrompt = kind === "results" ? [buildQuickTrainingExtract(state, range), quickNote.trim()].filter(Boolean).join("\n\n") : buildCoachPrompt(
    state,
    resolveCoachOptionsFromDraft(activeDraft, state, localDate(), {
      planKind: kind,
      ...(kind === "single" ? {} : { planCount }),
      days: quickDays,
      // null clears a saved dialog cutoff; undefined would silently keep it.
      since: null,
      sinceAt: null,
      emphasis: quickNote.trim(),
    }),
    localDate(),
  );
  const includedCount = COACH_BRIEF_SECTION_ITEMS.filter((item) => activeDraft.includeSections[item.key]).length;
  const on = activeDraft.includeSections;
  const included = [on.goals && hasGoals ? "goals" : "", on.recentTraining ? `last ${quickDays} days` : "", on.restrictions ? "limits" : ""].filter(Boolean);
  const includesText = included.length ? included.join(", ") : "only your request";
  const wants = [
    ["single", "My next workout", includesText.charAt(0).toUpperCase() + includesText.slice(1)],
    ["multi_day", "A week of workouts", "Same, for every day you train"],
    ["results", "Talk about my results", "Just what you did"],
  ] as const;
  const copySummary = async () => {
    if (kind === "results") { await copy(quickPrompt, "Copied. Paste it into your AI chat"); return; }
    if (!(await copy(quickPrompt, "Copied. Paste it into your AI chat")) || demoActive) return;
    const now = new Date(), stampedAt = now.toISOString(), today = localDate(now);
    onRememberCheckIn?.({
      date: today,
      energy: resolvedQuick.energy,
      sleep: resolvedQuick.sleep,
      soreness: resolvedQuick.soreness,
      restrictions: resolvedQuick.restrictions,
      schedule: resolvedQuick.schedule,
      equipment: resolvedQuick.equipment,
      timeAvailable: resolvedQuick.timeAvailable,
    });
    onMarkSent?.(stampedAt);
    if (activeDraft.since) setDraft((current) => ({ ...current, since: today, sinceAt: stampedAt }));
  };
  return (
    <div className="page-stack">
      <section className="topline"><div><h1>Coach</h1><p className="page-subtitle">Works with any AI chat. Free.</p></div></section>
      <section className="coach-step" aria-label="Copy for your AI">
        <h2>What do you want?</h2>
        <div className="coach-wants" role="group" aria-label="What to ask for">
          {wants.map(([value, label, note]) => <button key={value} type="button" aria-label={label} aria-pressed={kind === value} onClick={() => setKind(value)}><i aria-hidden="true">{kind === value && <Check />}</i><span><strong>{label}</strong><small>{note}</small></span></button>)}
        </div>
        {kind === "multi_day" && <div className="coach-count" role="group" aria-label="How many workouts"><span>How many workouts?</span>
          <div className="choice-chips">{[2, 3, 4, 5].map((count) => <button key={count} type="button" aria-pressed={planCount === count} onClick={() => setDraft((current) => ({ ...current, planCount: count }))}>{count}</button>)}</div></div>}
        {kind === "results" && <ChoiceChips label="How much?" value={range} options={RESULT_RANGES} onChange={setRange} />}
        {kind !== "results" && onGymChange && <GymPicker settings={state.settings} onChange={(update) => { setDraft((current) => ({ ...current, equipment: undefined })); onGymChange(update); }} />}
        <Input
          value={quickNote}
          onChange={(event) => setQuickNote(event.target.value)}
          placeholder="Anything to add? 45 min, sore legs"
          aria-label="Anything to add for your AI"
          className="h-12 border-0 bg-white/[0.07] text-base text-white placeholder:text-white/55"
        />
        <Button onClick={() => void copySummary()} className="today-main-button"><Copy /> Copy for AI</Button>
        <details className="coach-change">
          <summary><span>What is in it</span> <b>See or change</b></summary>
          <div className="coach-change-body">
            {kind !== "results" && <>
            {(() => {
              const trimmedEnergy = quickEnergy.trim();
              const numericEnergy = /^(?:10|[1-9])$/.test(trimmedEnergy) ? Number(trimmedEnergy) : null;
              const sliderValue = numericEnergy ?? 5;
              const isTouched = Boolean(trimmedEnergy);
              const sliderPct = numericEnergy !== null ? `${((numericEnergy - 1) / 9) * 100}%` : "0%";
              return (
                <div className={`coach-energy${isTouched ? " is-set" : ""}`}>
                  <span className={"shrink-0 font-bold"}>Energy</span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    data-touched={isTouched ? "true" : "false"}
                    style={{ "--slider-pct": sliderPct } as React.CSSProperties}
                    aria-label="Quick energy (1 to 10)"
                    aria-valuetext={numericEnergy !== null ? `${numericEnergy} of 10` : trimmedEnergy || "Unspecified"}
                    value={sliderValue}
                    onChange={(event) => setQuickEnergy(event.target.value)}
                    onPointerUp={(event) => { if (!trimmedEnergy) setQuickEnergy(event.currentTarget.value); }}
                    onClick={(event) => { if (!trimmedEnergy) setQuickEnergy(event.currentTarget.value); }}
                    onKeyDown={(event) => {
                      if (!trimmedEnergy && (event.key === "Enter" || event.key === " ")) {
                        event.preventDefault();
                        setQuickEnergy(event.currentTarget.value);
                      }
                    }}
                    className="coach-energy-slider min-h-11 w-full min-w-[72px] flex-1 cursor-pointer"
                  />
                  {isTouched && (
                    <button
                      type="button"
                      aria-label={`Energy ${trimmedEnergy}. Tap to clear to unspecified.`}
                      onClick={() => setQuickEnergy(null)}
                      className="-my-2 -mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center"
                    >
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--lime)] px-2 py-0.5 text-xs font-black tabular-nums text-[#11140d]">
                        <span className="max-w-[56px] truncate">{numericEnergy !== null ? numericEnergy : trimmedEnergy}</span>{" "}
                        <span aria-hidden="true">×</span>
                      </span>
                    </button>
                  )}
                </div>
              );
            })()}
            <div className="coach-days"><span className="font-bold">Training to include</span><div className="choice-chips" role="group" aria-label="Quick history window">
              {([7, 14] as const).map((d) => (
                <button key={d} type="button" aria-pressed={quickDays === d} onClick={() => setQuickDays(d)}>
                  {d} days
                </button>
              ))}
            </div></div>
          <details className="sheet-more">
            <summary>
              <span>What is included</span>
              <span className="sheet-more-value">{includedCount} of {COACH_BRIEF_SECTION_ITEMS.length}</span><ChevronDown aria-hidden="true" />
            </summary>
            <div className="switch-list">
              {COACH_BRIEF_SECTION_ITEMS.map(({ key, label }) => (
                <SwitchRow key={key} label={label} checked={activeDraft.includeSections[key]} onChange={(on) => setDraft((current) => ({ ...current, includeSections: { ...current.includeSections, [key]: on } }))} />
              ))}
              <SwitchRow label="FITLOG format rules" checked={activeDraft.includeFitlogRules !== false} onChange={(on) => setDraft((current) => ({ ...current, includeFitlogRules: on }))} />
            </div>
          </details>
          </>}
          {kind !== "results" && <details className="coach-goals"><summary><h2>Your goals</h2><span>{countLabel(state.goals.filter(goal => goal.trim()).length, "goal", "goals")}</span></summary>{hasGoals ? <ol>{state.goals.filter(goal => goal.trim()).map((goal, index, goals) => <li key={goalListKey(goals, index)}><span>{index + 1}</span><p>{goal}</p></li>)}</ol> : <p>Add your goals, with the most important first.</p>}{onEditGoals && <Button variant="ghost" onClick={onEditGoals} className="min-h-11">Edit goals</Button>}</details>}
          <details key={kind} open={kind === "results"} className="sheet-more min-w-0 max-w-full">
            <summary>
              <span>Preview exact text</span>
              <span className="sheet-more-value">{quickPrompt.length.toLocaleString()} letters</span><ChevronDown aria-hidden="true" />
            </summary>
            <pre className="mt-2 max-h-56 max-w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere] touch-pan-y text-xs leading-5 text-white/80">{quickPrompt}</pre>
          </details>
          {kind !== "results" && <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" className="start-second basis-full" onClick={() => onBuild(kind)}><SlidersHorizontal aria-hidden="true" /> All options and templates</button>
            <Button type="button" variant="outline" onClick={handleClearDraft} className="coach-clear">Clear draft</Button>
          </div>}
          </div>
        </details>
        {(!hasGoals || !hasProfile) && <div className="flex flex-wrap gap-2">
          {!hasGoals && onEditGoals && <Button variant="outline" onClick={onEditGoals} className="min-h-11">Add goals</Button>}
          {!hasProfile && onEditProfile && <Button variant="outline" onClick={onEditProfile} className="min-h-11">Add coach profile</Button>}
        </div>}
      </section>
      <section className="coach-step" aria-label="Paste the answer">
        <h2>Got an answer?</h2>
        <button type="button" className="start-second" onClick={onImport}><Clipboard aria-hidden="true" /> Paste workout</button>
        <p>Copy the AI’s whole reply first. You check it before anything is saved.</p>
        <details className="coach-format-disclosure"><summary>The answer does not work? <ChevronDown aria-hidden="true" /></summary><div className="coach-quick-row"><div><strong>FITLOG format</strong><small>FITLOG is how an AI writes a workout the app can read. Copy these rules into the chat and ask again.</small></div><div className="coach-quick-controls"><Button type="button" variant="outline" onClick={() => copy(FITLOG_V3_INSTRUCTIONS, "FITLOG format copied")}><Copy /> Copy format</Button><Button type="button" variant="outline" onClick={() => copy(NEW_COACH_PROFILE_PARAGRAPH, "Coach profile paragraph copied")}><Copy /> Copy profile paragraph</Button></div></div><pre className="fitlog-example">{exampleFitlogV3()}</pre></details>
      </section>
      <Dialog open={Boolean(manualCopy)} onOpenChange={(open) => { if (!open) setManualCopy(null); }}><DialogContent className="max-h-[85dvh] border-white/10 bg-[#151713] text-white sm:max-w-lg"><DialogHeader><DialogTitle>{manualCopy?.title}</DialogTitle><DialogDescription className="text-white/55">Select and copy this text into your existing chat.</DialogDescription></DialogHeader><pre className="max-h-[60dvh] max-w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere] touch-pan-y rounded-lg border border-white/10 bg-black/20 p-3 text-sm leading-5 select-text">{manualCopy?.text}</pre></DialogContent></Dialog>
    </div>
  );
}
