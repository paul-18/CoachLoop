import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { AppSettings } from "../domain/training-types";
import { COLOR_THEMES, MUSCLE_COLORS, DEFAULT_PROGRESS_SECTIONS, DEFAULT_WEEKLY_CARDS, PROGRESS_SECTION_OPTIONS, WEEKLY_CARD_OPTIONS, liftsOrder, toggleChoice } from "../domain/display-preferences";
import { coverageLevels } from "./coverage-scale";
import { movedItem, useDragRows } from "./drag-rows";
import { SwitchRow, type UpdateSettings } from "./settings-parts";
export type { UpdateSettings } from "./settings-parts";
type Choices = { settings: AppSettings; onUpdate: UpdateSettings };

export function AccentColors({ settings, onUpdate }: Choices) {
  return <fieldset><legend className="font-bold">App accent color</legend><p className="mt-1 text-sm text-white/60">Keep the dark background and choose your accent.</p><div className="theme-options">{COLOR_THEMES.map(theme => <button type="button" key={theme.id} aria-pressed={(settings.colorTheme ?? "lime") === theme.id} onClick={() => onUpdate(current => ({ ...current, colorTheme: theme.id }))}><i style={{ background: theme.color }} /><span>{theme.label}</span><span aria-hidden="true">{(settings.colorTheme ?? "lime") === theme.id ? "✓" : ""}</span></button>)}</div><Button variant="ghost" className="mt-2" onClick={() => onUpdate(current => ({ ...current, colorTheme: "lime" }))}>Restore default accent</Button></fieldset>;
}

/** Each choice shows its own four steps, from a few sets to many. The children are the preview above them. */
export function MuscleColors({ settings, onUpdate, children }: Choices & { children?: ReactNode }) {
  const chosen = settings.muscleColor ?? "theme";
  return <fieldset><legend className="font-bold">Muscle color</legend><p className="mt-1 text-sm text-white/60">For the muscles on the body picture. The rest of the app keeps its accent.</p>{children}<div className="theme-options">{MUSCLE_COLORS.map((id) => {
    const steps = coverageLevels({ muscleColor: id, colorTheme: settings.colorTheme }).slice(1);
    return <button type="button" key={id} aria-pressed={chosen === id} onClick={() => onUpdate((current) => ({ ...current, muscleColor: id }))}><i className="muscle-steps">{steps.map((step) => <b key={step.label} style={{ background: step.color }} />)}</i><span>{id === "theme" ? "App color" : id === "gold" ? "Gold" : COLOR_THEMES.find((theme) => theme.id === id)?.label}</span><span aria-hidden="true">{chosen === id ? "✓" : ""}</span></button>;
  })}</div></fieldset>;
}

export function WeeklyCardChoices({ settings, onUpdate }: Choices) {
  const weekly = settings.weeklyCards ?? DEFAULT_WEEKLY_CARDS;
  return <fieldset><legend className="font-bold">Last 7 days cards</legend><p className="mt-1 text-sm text-white/60">What to count in your last 7 days. This does not change your quick-log buttons.</p><div className="switch-list">{WEEKLY_CARD_OPTIONS.map(option => <SwitchRow key={option.id} label={option.label} checked={weekly.includes(option.id)} onChange={checked => onUpdate(current => ({ ...current, weeklyCards: toggleChoice(current.weeklyCards ?? DEFAULT_WEEKLY_CARDS, option.id, checked) }))} />)}</div><Button variant="ghost" className="mt-2" onClick={() => onUpdate(current => ({ ...current, weeklyCards: [...DEFAULT_WEEKLY_CARDS] }))}>Restore default cards</Button></fieldset>;
}

export function ProgressSectionChoices({ settings, onUpdate }: Choices) {
  const sections = settings.progressSections ?? DEFAULT_PROGRESS_SECTIONS;
  return <fieldset><legend className="font-bold">Progress sections</legend><div className="switch-list">{PROGRESS_SECTION_OPTIONS.filter(option => option.id !== "calendar").map(option => <SwitchRow key={option.id} label={option.label} checked={sections.includes(option.id)} onChange={checked => onUpdate(current => ({ ...current, progressSections: toggleChoice(current.progressSections ?? DEFAULT_PROGRESS_SECTIONS, option.id, checked) }))} />)}{settings.startLine && <SwitchRow label="Since your start line" checked={!settings.hideStartLineCard} onChange={checked => onUpdate(current => ({ ...current, hideStartLineCard: !checked }))} />}</div><Button variant="ghost" className="mt-2" onClick={() => onUpdate(current => ({ ...current, progressSections: PROGRESS_SECTION_OPTIONS.map(option => option.id), ...(current.hideStartLineCard ? { hideStartLineCard: false } : {}) }))}>Show all sections</Button></fieldset>;
}

export function LiftsOrder({ settings, onUpdate }: Choices) {
  const shown = settings.progressSections ?? DEFAULT_PROGRESS_SECTIONS;
  const order = liftsOrder(settings.liftsOrder).filter((id) => shown.includes(id));
  const { list, row, handle } = useDragRows<HTMLOListElement>(order.length, (from, to) => onUpdate((current) => {
    const next = movedItem(order, from, to);
    return { ...current, liftsOrder: [...next, ...liftsOrder(current.liftsOrder).filter((id) => !next.includes(id))] };
  }));
  if (order.length < 2) return null;
  const name = (id: string) => PROGRESS_SECTION_OPTIONS.find((option) => option.id === id)?.label ?? id;
  return <fieldset><legend className="font-bold">Order on the Lifts page</legend><p className="mt-1 text-sm text-white/60">Drag the handle to move a card up or down.</p>
    <ol ref={list} className="goal-list mt-2">{order.map((id, index) => <li key={id} data-lifts-section={id} {...row(index)}><span className="pin-row"><strong>{name(id)}</strong></span>{handle(index, name(id))}</li>)}</ol></fieldset>;
}

/** The order list grows and shrinks with the switches, so it sits below them: above, every tap would move the row under your finger.
 * Used by Modify Progress; Settings shows the same choices on its own pages. */
export function DisplayPreferences(props: Choices) {
  return <div className="display-preferences space-y-6"><ProgressSectionChoices {...props} /><LiftsOrder {...props} /><WeeklyCardChoices {...props} /></div>;
}
