"use client";

import { useState } from "react";
import { Clipboard, Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { buildQuickTrainingExtract, NEW_COACH_PROFILE_PARAGRAPH, type QuickTrainingRange } from "../interchange/coach-export";
import { exampleFitlogV3, FITLOG_V3_INSTRUCTIONS } from "../interchange/fitlog";
import type { TrainingState } from "../domain/training-types";
import { copyText } from "./shared";
import { goalListKey } from "./goal-examples";

export function CoachView({ state, onBuild, onImport, onEditGoals, onEditProfile }: { state: TrainingState; onBuild: (kind?: "single" | "multi_day" | "templates") => void; onImport: () => void; onEditGoals?: () => void; onEditProfile?: () => void }) {
  const [range, setRange] = useState<QuickTrainingRange>("last");
  const [manualCopy, setManualCopy] = useState<{ title: string; text: string } | null>(null);
  const copy = async (content: string, success: string) => {
    if (await copyText(content)) {
      toast.success(success);
    } else {
      setManualCopy({ title: success.replace(" copied", ""), text: content });
      toast.error("Automatic copy was blocked. Select the text to copy it.");
    }
  };
  const hasGoals = state.goals.some(goal => goal.trim());
  const hasProfile = Boolean(state.coachProfile.trim());
  return (
    <div className="page-stack">
      <section className="topline"><h1>Coach</h1></section>
      <details className="coach-goals"><summary><h2>Your priorities</h2><span>{state.goals.filter(goal => goal.trim()).length} goals</span></summary><div className="flex items-center justify-end gap-3">{onEditGoals && <Button variant="ghost" onClick={onEditGoals}>Edit goals</Button>}</div>{hasGoals ? <ol>{state.goals.filter(goal => goal.trim()).map((goal, index, goals) => <li key={goalListKey(goals, index)}><span>{index + 1}</span><p>{goal}</p></li>)}</ol> : <p>Add your goals in Settings, with the most important first.</p>}<p className="coach-goals-note">Edit and reorder in Settings → Training goals. Chat with your AI outside the app; nothing is sent automatically.</p></details>
      <section className="coach-action-row"><div><h2>Ask for your next workout</h2><p>{hasGoals && hasProfile ? "Build a brief to paste into your AI chat for your next session, multiple workouts, or reusable templates. Nothing is sent automatically." : "Build a brief from your goals and equipment to paste into your AI chat. Nothing is sent automatically."}</p></div><div className="flex flex-wrap gap-2"><Button onClick={() => onBuild("single")} className="bg-[var(--lime)] font-black text-[#11140d]"><Copy /> Build coach brief</Button><Button type="button" variant="outline" onClick={() => onBuild("multi_day")} className="border-white/12 text-white">Plan 2–5 workouts</Button><Button type="button" variant="outline" onClick={() => onBuild("templates")} className="border-white/12 text-white">Design templates</Button>{!hasGoals && onEditGoals && <Button variant="outline" onClick={onEditGoals}>Add goals</Button>}{!hasProfile && onEditProfile && <Button variant="outline" onClick={onEditProfile}>Add coach profile</Button>}</div></section>
      <section className="coach-action-row"><div><h2>Bring the workout back</h2><p>Review the FITLOG plan, then start or save it.</p></div><Button onClick={onImport} variant="outline" className="border-white/12 text-white"><Clipboard /> Paste or save workout</Button></section>
      <section className="coach-quick-copy" aria-label="Quick copy for an existing chat">
        <h2>Quick update for an existing chat</h2>

        <div className="coach-quick-row"><div><strong>Recent training</strong><small>Completed sessions and logged results only</small></div><div className="coach-quick-controls"><NativeSelect value={range} onChange={(event) => setRange(event.target.value as QuickTrainingRange)} aria-label="Training to copy"><NativeSelectOption value="last">Last workout</NativeSelectOption><NativeSelectOption value="today">Today</NativeSelectOption><NativeSelectOption value="two-days">Last 2 days</NativeSelectOption><NativeSelectOption value="seven-days">Last 7 days</NativeSelectOption><NativeSelectOption value="fourteen-days">Last 14 days</NativeSelectOption><NativeSelectOption value="thirty-days">Last 30 days</NativeSelectOption><NativeSelectOption value="sixty-days">Last 60 days</NativeSelectOption></NativeSelect><Button type="button" variant="outline" onClick={() => copy(buildQuickTrainingExtract(state, range), "Training copied")}><Copy /> Copy</Button></div></div>
        <details className="coach-format-disclosure"><summary>Need the FITLOG format?</summary><div className="coach-quick-row"><div><strong>FITLOG format</strong><small>The plain-text workout this app imports. Copy it into your AI chat so replies come back in the right shape.</small></div><div className="coach-quick-controls"><Button type="button" variant="outline" onClick={() => copy(FITLOG_V3_INSTRUCTIONS, "FITLOG format copied")}><Copy /> Copy format</Button><Button type="button" variant="outline" onClick={() => copy(NEW_COACH_PROFILE_PARAGRAPH, "Coach profile paragraph copied")}><Copy /> Copy profile paragraph</Button></div></div><pre className="fitlog-example">{exampleFitlogV3()}</pre></details>
      </section>
      <Dialog open={Boolean(manualCopy)} onOpenChange={(open) => { if (!open) setManualCopy(null); }}><DialogContent className="max-h-[85dvh] border-white/10 bg-[#151713] text-white sm:max-w-lg"><DialogHeader><DialogTitle>{manualCopy?.title}</DialogTitle><DialogDescription className="text-white/55">Select and copy this text into your existing chat.</DialogDescription></DialogHeader><pre className="max-h-[60dvh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-white/10 bg-black/20 p-3 text-sm leading-5 select-text">{manualCopy?.text}</pre></DialogContent></Dialog>
    </div>
  );
}
