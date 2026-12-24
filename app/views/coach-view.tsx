"use client";

import { useEffect, useState } from "react";
import { Clipboard, Copy, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { COACH_BRIEF_SECTION_ITEMS, clearCoachDraft, defaultCoachDraft, loadCoachDraft, normalizeCoachDraftForDay, resolveCoachOptionsFromDraft, saveCoachDraft, type CoachDraft } from "../domain/coach-draft";
import { buildCoachPrompt, buildQuickTrainingExtract, NEW_COACH_PROFILE_PARAGRAPH, type QuickTrainingRange } from "../interchange/coach-export";
import { exampleFitlogV3, FITLOG_V3_INSTRUCTIONS } from "../interchange/fitlog";
import { localDate, type CoachCheckIn, type TrainingState } from "../domain/training-types";
import { copyText, countLabel } from "./shared";
import { goalListKey } from "./goal-examples";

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
  const [kind, setKind] = useState<"single" | "multi_day" | "templates">("single");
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
      setManualCopy({ title: success.replace(" copied", ""), text: content });
      toast.error("Automatic copy was blocked. Select the text to copy it.");
      return false;
    }
  };
  const hasGoals = state.goals.some(goal => goal.trim());
  const hasProfile = Boolean(state.coachProfile.trim());
  const quickPrompt = buildCoachPrompt(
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
  const included = [on.goals && hasGoals ? "goals" : "", on.recentTraining ? `last ${kind === "templates" ? Math.max(14, quickDays) : quickDays} days` : "", on.restrictions ? "limits" : ""].filter(Boolean);
  const includesText = included.length ? included.join(", ").replace(/, ([^,]*)$/, " and $1") : "only your request";
  return (
    <div className="page-stack">
      <section className="topline"><div><h1>Coach</h1><p className="page-subtitle">Use any AI chat to plan your training.</p></div></section>
      <section className="coach-step" aria-label="Copy your summary">
        <h2><span aria-hidden="true">1</span>Copy your summary</h2>
        <div className="choice-chips" role="group" aria-label="What to ask for">
          {([["single", "Next workout"], ["multi_day", "Whole week"], ["templates", "Templates"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={kind === value} onClick={() => setKind(value)}>{label}</button>)}
        </div>
        {kind !== "single" && <div className="coach-count" role="group" aria-label={kind === "templates" ? "How many templates" : "How many workouts"}><span>{kind === "templates" ? "How many templates?" : "How many workouts?"}</span>
          <div className="choice-chips">{[2, 3, 4, 5].map((count) => <button key={count} type="button" aria-pressed={planCount === count} onClick={() => setDraft((current) => ({ ...current, planCount: count }))}>{count}</button>)}</div></div>}
        <Input
          value={quickNote}
          onChange={(event) => setQuickNote(event.target.value)}
          placeholder="Anything to add? 45 min, sore legs"
          aria-label="Optional note for quick brief"
          className="h-12 border-0 bg-white/[0.07] text-base text-white placeholder:text-white/55"
        />
        <Button
              onClick={async () => {
                if ((await copy(quickPrompt, "Copied. Paste it into your AI chat")) && !demoActive) {
                  const now = new Date();
                  const stampedAt = now.toISOString();
                  const today = localDate(now);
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
                  if (activeDraft.since) {
                    setDraft((current) => ({ ...current, since: today, sinceAt: stampedAt }));
                  }
                }
              }}
              className="today-main-button"
            >
              <Copy /> Copy for AI
        </Button>
        <details className="coach-change">
          <summary><span>Includes {includesText}.</span> <b>Change</b></summary>
          <div className="mt-2.5 flex items-center gap-2">
            {(() => {
              const trimmedEnergy = quickEnergy.trim();
              const numericEnergy = /^(?:10|[1-9])$/.test(trimmedEnergy) ? Number(trimmedEnergy) : null;
              const sliderValue = numericEnergy ?? 5;
              const isTouched = Boolean(trimmedEnergy);
              const sliderPct = numericEnergy !== null ? `${((numericEnergy - 1) / 9) * 100}%` : "0%";
              return (
                <div className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border px-3 transition-colors ${isTouched ? "border-[var(--lime)]/35 bg-[var(--lime)]/[0.08]" : "border-white/10 bg-black/25"}`}>
                  <span className={`shrink-0 text-xs font-bold ${isTouched ? "text-[var(--lime)]" : "text-white/55"}`}>Energy</span>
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
            <div className="inline-flex shrink-0 items-center rounded-full border border-white/10 bg-black/25 p-0.5" role="group" aria-label="Quick history window">
              {([7, 14] as const).map((d) => (
                <button key={d} type="button" aria-pressed={quickDays === d} onClick={() => setQuickDays(d)} className={`min-h-11 min-w-11 shrink-0 rounded-full px-3 text-xs font-bold tabular-nums ${quickDays === d ? "bg-[var(--lime)] text-[#11140d]" : "text-white/75"}`}>
                  {d}d
                </button>
              ))}
            </div>
          </div>
          <details className="mt-2.5 rounded-xl border border-white/8 bg-black/15 px-3 py-2">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/80">
              <span>What is included</span>
              <span className="text-white/55">{includedCount}/{COACH_BRIEF_SECTION_ITEMS.length}</span>
            </summary>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {COACH_BRIEF_SECTION_ITEMS.map(({ key, label }) => (
                <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-white/85">
                  <Checkbox
                    checked={activeDraft.includeSections[key]}
                    onCheckedChange={(checked) => setDraft((current) => ({
                      ...current,
                      includeSections: { ...current.includeSections, [key]: Boolean(checked) },
                    }))}
                  />
                  <span>{label}</span>
                </label>
              ))}
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-white/85 sm:col-span-2">
                <Checkbox
                  checked={activeDraft.includeFitlogRules !== false}
                  onCheckedChange={(checked) => setDraft((current) => ({
                    ...current,
                    includeFitlogRules: Boolean(checked),
                  }))}
                />
                <span>Include FITLOG format rules</span>
              </label>
            </div>
          </details>
          <details className="mt-2 min-w-0 max-w-full rounded-xl border border-white/8 bg-black/15 px-3 py-2">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between text-xs font-bold text-white/80">
              <span>Preview exact text</span>
              <span className="tabular-nums text-white/55">{quickPrompt.length.toLocaleString()} letters</span>
            </summary>
            <pre className="mt-2 max-h-56 max-w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere] touch-pan-y text-xs leading-5 text-white/80">{quickPrompt}</pre>
          </details>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => onBuild(kind)} className="min-h-11 flex-1 border-white/12 text-white"><SlidersHorizontal /> All options</Button>
            <Button type="button" variant="outline" onClick={handleClearDraft} className="min-h-11 border-white/12 text-white/80">Clear draft</Button>
          </div>
        </details>
        {(!hasGoals || !hasProfile) && <div className="flex flex-wrap gap-2">
          {!hasGoals && onEditGoals && <Button variant="outline" onClick={onEditGoals} className="min-h-11">Add goals</Button>}
          {!hasProfile && onEditProfile && <Button variant="outline" onClick={onEditProfile} className="min-h-11">Add coach profile</Button>}
        </div>}
      </section>
      <section className="coach-step" aria-label="Paste the answer">
        <h2><span aria-hidden="true">2</span>Paste the answer</h2>
        <p>Copy the AI’s whole reply, then tap here. You check it before anything is saved.</p>
        <button type="button" className="start-second" onClick={onImport}><Clipboard aria-hidden="true" /> Paste workout</button>
      </section>
      <details className="coach-goals"><summary><h2>Your priorities</h2><span>{countLabel(state.goals.filter(goal => goal.trim()).length, "goal", "goals")}</span></summary><div className="flex items-center justify-end gap-3">{onEditGoals && <Button variant="ghost" onClick={onEditGoals}>Edit goals</Button>}</div>{hasGoals ? <ol>{state.goals.filter(goal => goal.trim()).map((goal, index, goals) => <li key={goalListKey(goals, index)}><span>{index + 1}</span><p>{goal}</p></li>)}</ol> : <p>Add your goals in Settings, with the most important first.</p>}<p className="coach-goals-note">Edit them in Settings, Goals and events.</p></details>
      <section className="coach-quick-copy" aria-label="Quick copy for an existing chat">
        <h2>Only want to share results?</h2>
        <div className="coach-quick-row"><div><strong>Recent training</strong><small>Just what you did, for a chat you already have</small></div><div className="coach-quick-controls"><NativeSelect value={range} onChange={(event) => setRange(event.target.value as QuickTrainingRange)} aria-label="Training to copy"><NativeSelectOption value="last">Last workout</NativeSelectOption><NativeSelectOption value="today">Today</NativeSelectOption><NativeSelectOption value="two-days">Last 2 days</NativeSelectOption><NativeSelectOption value="seven-days">Last 7 days</NativeSelectOption><NativeSelectOption value="fourteen-days">Last 14 days</NativeSelectOption><NativeSelectOption value="thirty-days">Last 30 days</NativeSelectOption><NativeSelectOption value="sixty-days">Last 60 days</NativeSelectOption></NativeSelect><Button type="button" variant="outline" onClick={() => copy(buildQuickTrainingExtract(state, range), "Training copied")}><Copy /> Copy</Button></div></div>
        <details className="coach-format-disclosure"><summary>Need the FITLOG format?</summary><div className="coach-quick-row"><div><strong>FITLOG format</strong><small>If your AI’s answer does not import, copy these rules into the chat and ask again.</small></div><div className="coach-quick-controls"><Button type="button" variant="outline" onClick={() => copy(FITLOG_V3_INSTRUCTIONS, "FITLOG format copied")}><Copy /> Copy format</Button><Button type="button" variant="outline" onClick={() => copy(NEW_COACH_PROFILE_PARAGRAPH, "Coach profile paragraph copied")}><Copy /> Copy profile paragraph</Button></div></div><pre className="fitlog-example">{exampleFitlogV3()}</pre></details>
      </section>
      <Dialog open={Boolean(manualCopy)} onOpenChange={(open) => { if (!open) setManualCopy(null); }}><DialogContent className="max-h-[85dvh] border-white/10 bg-[#151713] text-white sm:max-w-lg"><DialogHeader><DialogTitle>{manualCopy?.title}</DialogTitle><DialogDescription className="text-white/55">Select and copy this text into your existing chat.</DialogDescription></DialogHeader><pre className="max-h-[60dvh] max-w-full overflow-y-auto overflow-x-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere] touch-pan-y rounded-lg border border-white/10 bg-black/20 p-3 text-sm leading-5 select-text">{manualCopy?.text}</pre></DialogContent></Dialog>
    </div>
  );
}
