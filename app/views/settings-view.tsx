"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, DatabaseBackup, Dumbbell, Info, LayoutGrid, ListChecks, Palette, ShieldCheck, Target, UserRound, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_VERSION } from "../app-release";
import { COLOR_THEMES } from "../domain/display-preferences";
import { exerciseMappingEntries } from "../domain/training-coverage";
import type { TrainingState } from "../domain/training-types";
import type { RestoreMode } from "../persistence/backup-tools";
import type { ReviewedRestore } from "../persistence/backup-review";
import type { SettingsSection } from "../shell/use-shell-navigation";
import { useLocalDay } from "../pwa/use-local-day";
import { AliasManager } from "./alias-manager";
import { BenchmarkSettings } from "./benchmark-settings";
import { MuscleMappingSettings } from "./muscle-mapping-settings";
import { SettingsAboutApp, type AppUpdateProps } from "./settings-about-app";
import { SettingsAboutYou } from "./settings-about-you";
import { backupAge, SettingsBackup, useBackupExport } from "./settings-backup";
import { SettingsConflicts } from "./settings-conflicts";
import { SettingsDefaults } from "./settings-defaults";
import { SettingsColors, SettingsVisible } from "./settings-display";
import { SettingsGoals } from "./settings-goals";
import { SettingsGroup, SettingsRow, type SetTrainingState } from "./settings-parts";
import { savesWithShareSheet } from "./shared";

const PAGES = {
  goals: ["Goals and events", Target],
  you: ["About you", UserRound],
  defaults: ["Workout defaults", Dumbbell],
  exercises: ["Exercises and tests", ListChecks],
  colors: ["Colors and pictures", Palette],
  visible: ["What shows on screen", LayoutGrid],
  backup: ["Backup and restore", DatabaseBackup],
  about: ["About and updates", Info],
} as const satisfies Record<string, readonly [string, LucideIcon]>;
export type SettingsPage = keyof typeof PAGES;

const SECTION_PAGE: Record<SettingsSection, SettingsPage | null> = { "training-goals": "goals", "coach-profile": "you", backup: "backup", about: "about", home: null };
const restText = (seconds: number) => seconds > 0 ? `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")} rest` : "no rest timer";
const isPage = (value: unknown): value is SettingsPage => typeof value === "string" && Object.hasOwn(PAGES, value);
/** The open page lives in the browser history, so the iPhone back swipe returns to the list. */
const pageFromHistory = (): SettingsPage | null => {
  if (typeof window === "undefined") return null;
  const page = (window.history.state as { settingsPage?: unknown } | null)?.settingsPage;
  return isPage(page) ? page : null;
};

type SettingsProps = Omit<AppUpdateProps, "release"> & {
  release?: string | null;
  openSection?: SettingsSection | null; onSectionOpened?: () => void; startPage?: SettingsPage;
  state: TrainingState; canonicalState: TrainingState; setState: SetTrainingState;
  onResolveConflict: (id: string, value: unknown) => Promise<void>;
  onRestoreBackup: (backup: TrainingState, recover?: boolean, mode?: RestoreMode, reviewed?: ReviewedRestore) => Promise<void>;
  onEquipmentChange?: () => void;
  onModifyProgress?: () => void; onReset: () => Promise<void>; localSaveStatus?: "saving" | "saved" | "error"; demoActive?: boolean;
};

export function SettingsView({ openSection = null, onSectionOpened, startPage, state, canonicalState, setState, onResolveConflict, onRestoreBackup, onModifyProgress, onEquipmentChange, onReset, localSaveStatus, demoActive = false, release = null, ...update }: SettingsProps) {
  const today = useLocalDay();
  const [page, setPage] = useState<SettingsPage | null>(() => startPage ?? (openSection ? SECTION_PAGE[openSection] : pageFromHistory()));
  // Coming from Coach with nothing written yet opens the editor straight away.
  const [startWriting, setStartWriting] = useState<SettingsSection | null>(openSection);
  const listScroll = useRef(0);
  const lastPage = useRef<SettingsPage | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { exportBackup } = useBackupExport({ state, canonicalState, setState, demoActive });

  useEffect(() => {
    if (!openSection) return;
    const next = SECTION_PAGE[openSection];
    window.history.replaceState({ ...(window.history.state as object | null), settingsPage: next ?? undefined }, "");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- A request from another tab.
    setPage(next);
    setStartWriting(openSection);
    onSectionOpened?.();
  }, [openSection, onSectionOpened]);
  useEffect(() => {
    const onPop = () => setPage(pageFromHistory());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (lastPage.current === page) return;
    const from = lastPage.current;
    lastPage.current = page;
    window.scrollTo({ top: page ? 0 : listScroll.current, behavior: "instant" });
    if (page) heading.current?.focus({ preventScroll: true });
    else if (from) document.getElementById(`settings-${from}`)?.focus({ preventScroll: true });
  }, [page]);

  const open = (next: SettingsPage) => {
    listScroll.current = window.scrollY;
    window.history.pushState({ view: "settings", settingsPage: next, settingsList: true }, "");
    setStartWriting(null);
    setPage(next);
  };
  const back = () => {
    if ((window.history.state as { settingsList?: boolean } | null)?.settingsList) { window.history.back(); return; }
    window.history.replaceState({ view: "settings" }, "");
    setPage(null);
  };

  if (!page) return <SettingsList state={state} today={today} demoActive={demoActive} updateReady={update.updateReady} onSave={() => void exportBackup()} onOpen={open}><SettingsConflicts conflicts={state.pendingConflicts ?? []} onResolve={onResolveConflict} /></SettingsList>;
  return (
    <div className="page-stack settings-page">
      <button type="button" className="settings-back" onClick={back}><ChevronLeft aria-hidden="true" /> Settings</button>
      <h1 ref={heading} tabIndex={-1}>{PAGES[page][0]}</h1>
      {page === "goals" && <SettingsGoals state={state} setState={setState} today={today} demoActive={demoActive} startAdding={startWriting === "training-goals" && !state.goals.length} />}
      {page === "you" && <SettingsAboutYou onEquipmentChange={onEquipmentChange} state={state} setState={setState} today={today} startEditing={startWriting === "coach-profile" && !state.coachProfile.trim()} />}
      {page === "defaults" && <SettingsDefaults state={state} setState={setState} />}
      {page === "exercises" && <><MuscleMappingSettings state={state} setState={setState} /><AliasManager state={state} setState={setState} /><BenchmarkSettings state={state} setState={setState} demoActive={demoActive} /></>}
      {page === "colors" && <SettingsColors state={state} setState={setState} />}
      {page === "visible" && <SettingsVisible state={state} setState={setState} onModifyProgress={() => onModifyProgress?.()} />}
      {page === "backup" && <SettingsBackup state={state} canonicalState={canonicalState} setState={setState} demoActive={demoActive} localSaveStatus={localSaveStatus} onRestoreBackup={onRestoreBackup} onReset={onReset} />}
      {page === "about" && <SettingsAboutApp {...update} release={release} demoActive={demoActive} />}
    </div>
  );
}

function SettingsList({ state, today, demoActive, updateReady, onSave, onOpen, children }: { state: TrainingState; today: string; demoActive: boolean; updateReady: boolean; onSave: () => void; onOpen: (page: SettingsPage) => void; children: React.ReactNode }) {
  const backup = backupAge(state, today);
  const goals = state.goals.filter((goal) => goal.trim()).length;
  const toReview = useMemo(() => exerciseMappingEntries(state).filter((entry) => !entry.reviewed).length, [state]);
  const { settings } = state;
  const values: Partial<Record<SettingsPage, string>> = {
    goals: goals ? `${goals} ${goals === 1 ? "goal" : "goals"}` : "None yet",
    you: "Equipment, limits",
    defaults: `${settings.defaultUnit} · ${restText(settings.defaultRestSec)}`,
    exercises: toReview ? `${toReview} to review` : undefined,
    colors: COLOR_THEMES.find((theme) => theme.id === (settings.colorTheme ?? "lime"))?.label,
    about: updateReady ? "Update ready" : APP_VERSION,
  };
  const row = (page: SettingsPage) => <SettingsRow key={page} id={`settings-${page}`} icon={PAGES[page][1]} label={PAGES[page][0]} value={values[page]} accent={page === "about" && updateReady} onOpen={() => onOpen(page)} />;
  return (
    <div className="page-stack settings-list">
      <section className="topline"><div><h1>Settings</h1></div></section>
      {children}
      <section className="settings-backup-card" aria-label="Backup">
        <span className="settings-row-icon"><ShieldCheck aria-hidden="true" /></span>
        <div><strong>{demoActive ? "Sample log" : backup.title}</strong><small>{demoActive ? "Backup is off in demo mode" : backup.note}</small></div>
        <Button disabled={demoActive} title={demoActive ? "Disabled in demo mode" : undefined} aria-label={savesWithShareSheet() ? "Save full backup" : "Download full backup"} onClick={onSave}>Save</Button>
      </section>
      <SettingsGroup title="Your training">{(["goals", "you", "defaults", "exercises"] as const).map(row)}</SettingsGroup>
      <SettingsGroup title="The app">{(["colors", "visible"] as const).map(row)}</SettingsGroup>
      <SettingsGroup title="Your data">{(["backup", "about"] as const).map(row)}</SettingsGroup>
    </div>
  );
}
