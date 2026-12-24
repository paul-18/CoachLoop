"use client";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { currentCoachCheckIn, type TrainingState } from "../domain/training-types";
import { activeGym } from "../domain/gyms";
import { DEFAULT_COACH_PROFILE } from "../interchange/coach-export";
import { GymPicker } from "./gym-picker";
import { settingsUpdater, type SetTrainingState } from "./settings-parts";
import { TextEditorDialog } from "./text-editor-dialog";

export function SettingsAboutYou({ state, setState, today, startEditing, onEquipmentChange }: { /** Equipment typed for one summary gives way to what is set here. */ onEquipmentChange?: () => void; state: TrainingState; setState: SetTrainingState; today: string; startEditing: boolean }) {
  const [textEdit, setTextEdit] = useState<{ value: string; starter?: boolean } | null>(() => startEditing ? { value: DEFAULT_COACH_PROFILE, starter: true } : null);
  const updateSettings = settingsUpdater(setState);
  return <>
      <section id="training-constraints" className="settings-panel">
        <h2 className="settings-page-title">Equipment and limits</h2>
        <p className="text-sm text-white/60">Used in the summary you copy for your AI coach.</p>
        {(() => {
          const checkIn = currentCoachCheckIn(state.settings.coachCheckIn, today);
          const updateConstraint = (field: "equipment" | "timeAvailable" | "restrictions", value: string) => {
            if (field === "equipment") onEquipmentChange?.();
            updateSettings((settings) => ({
              ...settings,
              coachCheckIn: {
                ...currentCoachCheckIn(settings.coachCheckIn, today),
                date: today,
                [field]: value,
              },
            }));
          };
          return (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2"><GymPicker settings={state.settings} onChange={(update) => { onEquipmentChange?.(); updateSettings(update); }} /></div>
              {!activeGym(state.settings) && <label className="field-label">
                Equipment
                <Input
                  value={checkIn.equipment ?? ""}
                  onChange={(event) => updateConstraint("equipment", event.target.value)}
                  placeholder="Barbell, dumbbells, pull-up bar…"
                  className="soft-field mt-2"
                />
              </label>}
              <label className="field-label">
                Time available
                <Input
                  value={checkIn.timeAvailable ?? ""}
                  onChange={(event) => updateConstraint("timeAvailable", event.target.value)}
                  placeholder="45 min"
                  className="soft-field mt-2"
                />
              </label>
              <label className="field-label sm:col-span-2">
                Restrictions
                <Input
                  value={checkIn.restrictions ?? ""}
                  onChange={(event) => updateConstraint("restrictions", event.target.value)}
                  placeholder="No overhead press, left knee tweaks…"
                  className="soft-field mt-2"
                />
              </label>
            </div>
          );
        })()}
      </section>
      <section id="coach-profile" className="settings-panel">
        <h2 className="settings-page-title">Coach profile</h2>
        <p className="mb-3 text-sm text-white/60">{state.coachProfile === DEFAULT_COACH_PROFILE ? "Starter profile. Change it anytime." : "Your background and how you like to be coached."}</p>
          <p className="profile-read-text">{state.coachProfile || "No profile yet."}</p>
          <div className="mt-4 flex flex-wrap gap-2"><Button variant="outline" onClick={() => setTextEdit({ value: state.coachProfile })}>Edit coach profile</Button><Button type="button" variant="ghost" size="sm" onClick={() => setTextEdit({ value: DEFAULT_COACH_PROFILE, starter: true })}><RotateCcw /> Use starter guidance</Button></div>
          <p className="mt-3 text-sm leading-5 text-white/60">Edit this whenever you want. Put today’s sleep, soreness, and upcoming PT in the note on Coach, not here. PT means a scheduled training event, such as pool PT.</p>
      </section>
      {textEdit && <TextEditorDialog compact={false} title="Edit coach profile" description={textEdit.starter ? "Starting profile. Edit it if you want, then Save. Nothing is stored until you save." : "Changes apply when you tap Save."} value={textEdit.value} allowEmpty onChange={(value) => setTextEdit((current) => current ? { ...current, value } : current)} onClose={() => setTextEdit(null)} onSave={() => {
        setState((current) => ({ ...current, coachProfile: textEdit.value, coachProfileUpdatedAt: new Date().toISOString() }));
        setTextEdit(null);
      }} />}
  </>;
}
