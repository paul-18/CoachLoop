"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronLeft, DatabaseBackup, Dumbbell, Info, LayoutGrid, ListChecks, Palette, ShieldCheck, Target, UserRound, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_VERSION_SHORT } from "../app-release";
import { guideTopic, isGuideTopic, type GuideTopicId } from "../domain/guide";
import { COLOR_THEMES } from "../domain/display-preferences";
import { exerciseMappingEntries } from "../domain/training-coverage";
import type { TrainingState } from "../domain/training-types";
import type { RestoreMode } from "../persistence/backup-tools";
import type { ReviewedRestore } from "../persistence/backup-review";
import type { SettingsSection } from "../shell/use-shell-navigation";
import { useLocalDay } from "../pwa/use-local-day";
import { AliasManager, SameExerciseCard, useSameExercises } from "./alias-manager";
import { GuideHome, GuideTopicPage } from "./guide-view";
import { MuscleMappingSettings } from "./muscle-mapping-settings";
import { isEmptyLog } from "../domain/backup-reminder";
import { SettingsAboutApp, type AppUpdateProps } from "./settings-about-app";
import { SettingsAboutYou } from "./settings-about-you";
import { backupAge, SettingsBackup, useBackupExport } from "./settings-backup";
import { SettingsConflicts } from "./settings-conflicts";
import { SettingsDefaults } from "./settings-defaults";
import { SettingsColors, SettingsVisible } from "./settings-display";
import { SettingsGoals } from "./settings-goals";
import { SettingsGroup, SettingsRow, type SetTrainingState } from "./settings-parts";

const PAGES = {
  guide: ["How to use the app", BookOpen],
  goals: ["Goals and dates", Target],
  you: ["About you", UserRound],
  defaults: ["Workout defaults", Dumbbell],
  exercises: ["Muscles and names", ListChecks],
  colors: ["Colors and pictures", Palette],
  visible: ["Your buttons", LayoutGrid],
  backup: ["Backup and restore", DatabaseBackup],
  about: ["About and updates", Info],
} as const satisfies Record<string, readonly [string, LucideIcon]>;
export type SettingsPage = keyof typeof PAGES;

const SECTION_PAGE: Record<SettingsSection, SettingsPage | null> = { "training-goals": "goals", "coach-profile": "you", backup: "backup", about: "about", guide: "guide", home: null };
const restText = (seconds: number) => seconds > 0 ? `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")} rest` : "no rest timer";
const isPage = (value: unknown): value is SettingsPage => typeof value === "string" && Object.hasOwn(PAGES, value);
/** The open page lives in the browser history, so the iPhone back swipe returns to the list. */
const pageFromHistory = (): SettingsPage | null => {
  if (typeof window === "undefined") return null;
  const page = (window.history.state as { settingsPage?: unknown } | null)?.settingsPage;
  return isPage(page) ? page : null;
};
const topicFromHistory = (): GuideTopicId | null => {
  if (typeof window === "undefined") return null;
  const state = window.history.state as { settingsPage?: unknown; guideTopic?: unknown } | null;
  return state?.settingsPage === "guide" && isGuideTopic(state.guideTopic) ? state.guideTopic : null;
};

type SettingsProps = Omit<AppUpdateProps, "release"> & {
  release?: string | null;
  openSection?: SettingsSection | null; onSectionOpened?: () => void; startPage?: SettingsPage;
  /** The topic to show when another tab opens the guide. */
  openTopic?: GuideTopicId | null;
  /** Starts a hands-on tour on the real screens. */
  onShowMe?: (topic: GuideTopicId) => void;
  /** Set while a tour runs: the guide itself came back on screen. */
  onGuideOpened?: () => void;
  state: TrainingState; canonicalState: TrainingState; setState: SetTrainingState;
  onResolveConflict: (id: string, value: unknown) => Promise<void>;
  onRestoreBackup: (backup: TrainingState, recover?: boolean, mode?: RestoreMode, reviewed?: ReviewedRestore) => Promise<void>;
  onEquipmentChange?: () => void;
  onModifyProgress?: () => void; onReset: () => Promise<void>; localSaveStatus?: "saving" | "saved" | "error"; demoActive?: boolean;
};

export function SettingsView({ openSection = null, openTopic = null, onShowMe, onGuideOpened, onSectionOpened, startPage, state, canonicalState, setState, onResolveConflict, onRestoreBackup, onModifyProgress, onEquipmentChange, onReset, localSaveStatus, demoActive = false, release = null, ...update }: SettingsProps) {
  const today = useLocalDay();
  const [page, setPage] = useState<SettingsPage | null>(() => startPage ?? (openSection ? SECTION_PAGE[openSection] : pageFromHistory()));
  const [topic, setTopic] = useState<GuideTopicId | null>(() => openSection ? (openSection === "guide" ? openTopic : null) : topicFromHistory());
  const [guideQuery, setGuideQuery] = useState("");
  const place = page === "guide" && topic ? `guide/${topic}` : page;
  // Coming from Coach with nothing written yet opens the editor straight away.
  const [startWriting, setStartWriting] = useState<SettingsSection | null>(openSection);
  const listScroll = useRef(0);
  const guideScroll = useRef(0);
  const lastPlace = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { exportBackup } = useBackupExport({ state, canonicalState, setState, demoActive });

  useEffect(() => {
    if (!openSection) return;
    const next = SECTION_PAGE[openSection];
    window.history.replaceState({ ...(window.history.state as object | null), settingsPage: next ?? undefined, guideTopic: (next === "guide" && openTopic) || undefined }, "");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- A request from another tab.
    setPage(next);
    setTopic(next === "guide" ? openTopic : null);
    setStartWriting(openSection);
    onSectionOpened?.();
  }, [openSection, openTopic, onSectionOpened]);
  useEffect(() => {
    const onPop = () => { setPage(pageFromHistory()); setTopic(topicFromHistory()); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // Only arriving at the guide counts, not the moment a tour sets off from it.
  const guideShown = useRef(false);
  useEffect(() => {
    if (page !== "guide") { guideShown.current = false; return; }
    if (openSection || guideShown.current) return;
    guideShown.current = true;
    onGuideOpened?.();
  }, [page, openSection, onGuideOpened]);
  useEffect(() => {
    if (lastPlace.current === place) return;
    const from = lastPlace.current, fromTopic = from?.startsWith("guide/") ? from.slice(6) : null;
    lastPlace.current = place;
    const backToGuide = place === "guide" && fromTopic !== null;
    window.scrollTo({ top: backToGuide ? guideScroll.current : place ? 0 : listScroll.current, behavior: "instant" });
    if (backToGuide) document.getElementById(`guide-${fromTopic}`)?.focus({ preventScroll: true });
    else if (place) heading.current?.focus({ preventScroll: true });
    else if (from) document.getElementById(`settings-${from.split("/")[0]}`)?.focus({ preventScroll: true });
  }, [place]);

  const open = (next: SettingsPage) => {
    listScroll.current = window.scrollY;
    const steps = (window.history.state as { guideSteps?: number } | null)?.guideSteps;
    window.history.pushState({ view: "settings", settingsPage: next, settingsList: true, ...(steps ? { guideSteps: steps + 1 } : null) }, "");
    setStartWriting(null);
    setTopic(null);
    setGuideQuery("");
    setPage(next);
  };
  const openGuideTopic = (next: GuideTopicId) => {
    const state = { view: "settings", settingsPage: "guide", guideTopic: next, settingsList: true };
    // From one topic to the next, back still returns to the list of topics.
    if (topic) window.history.replaceState({ ...(window.history.state as object | null), ...state, settingsList: (window.history.state as { settingsList?: boolean } | null)?.settingsList }, "");
    else { guideScroll.current = window.scrollY; window.history.pushState(state, ""); }
    setTopic(next);
  };
  const back = () => {
    if ((window.history.state as { settingsList?: boolean } | null)?.settingsList) { window.history.back(); return; }
    if (topic) { window.history.replaceState({ view: "settings", settingsPage: "guide" }, ""); setTopic(null); return; }
    window.history.replaceState({ view: "settings" }, "");
    setPage(null);
  };

  if (!page) return <SettingsList state={state} today={today} demoActive={demoActive} updateReady={update.updateReady} onSave={() => void exportBackup()} onOpen={open}><SettingsConflicts conflicts={state.pendingConflicts ?? []} onResolve={onResolveConflict} /></SettingsList>;
  return (
    <div className="page-stack settings-page">
      <button type="button" className="settings-back" onClick={back}><ChevronLeft aria-hidden="true" /> {topic ? PAGES.guide[0] : "Settings"}</button>
      <h1 ref={heading} tabIndex={-1}>{topic ? guideTopic(topic).title : PAGES[page][0]}</h1>
      {page === "guide" && (topic ? <GuideTopicPage key={topic} id={topic} onOpen={openGuideTopic} onShow={onShowMe} /> : <GuideHome query={guideQuery} onQuery={setGuideQuery} onOpen={openGuideTopic} onShow={onShowMe} />)}
      {page === "goals" && <SettingsGoals state={state} setState={setState} today={today} demoActive={demoActive} startAdding={startWriting === "training-goals" && !state.goals.length} />}
      {page === "you" && <SettingsAboutYou onEquipmentChange={onEquipmentChange} state={state} setState={setState} today={today} startEditing={startWriting === "coach-profile" && !state.coachProfile.trim()} />}
      {page === "defaults" && <SettingsDefaults state={state} setState={setState} />}
      {page === "exercises" && <><SameExerciseCard state={state} setState={setState} /><MuscleMappingSettings state={state} setState={setState} /><AliasManager state={state} setState={setState} /></>}
      {page === "colors" && <SettingsColors state={state} setState={setState} />}
      {page === "visible" && <SettingsVisible state={state} setState={setState} onModifyProgress={() => onModifyProgress?.()} />}
      {page === "backup" && <SettingsBackup state={state} canonicalState={canonicalState} setState={setState} demoActive={demoActive} localSaveStatus={localSaveStatus} onRestoreBackup={onRestoreBackup} onReset={onReset} />}
      {page === "about" && <SettingsAboutApp {...update} release={release} demoActive={demoActive} hasLog={!isEmptyLog(canonicalState)} />}
    </div>
  );
}

function SettingsList({ state, today, demoActive, updateReady, onSave, onOpen, children }: { state: TrainingState; today: string; demoActive: boolean; updateReady: boolean; onSave: () => void; onOpen: (page: SettingsPage) => void; children: React.ReactNode }) {
  const backup = backupAge(state, today);
  const goals = state.goals.filter((goal) => goal.trim()).length;
  const unknown = useMemo(() => exerciseMappingEntries(state).filter((entry) => !entry.target?.primary.length).length, [state]);
  const same = useSameExercises(state).groups.length;
  const { settings } = state;
  const values: Partial<Record<SettingsPage, string>> = {
    goals: goals ? `${goals} ${goals === 1 ? "goal" : "goals"}` : "None yet",
    you: "Equipment, limits",
    defaults: `${settings.defaultUnit} · ${restText(settings.defaultRestSec)}`,
    exercises: unknown ? `${unknown} to pick` : same ? `${same} to check` : undefined,
    colors: COLOR_THEMES.find((theme) => theme.id === (settings.colorTheme ?? "lime"))?.label,
    about: updateReady ? "Update ready" : APP_VERSION_SHORT,
  };
  const row = (page: SettingsPage) => <SettingsRow key={page} id={`settings-${page}`} icon={PAGES[page][1]} label={PAGES[page][0]} value={values[page]} accent={page === "about" && updateReady} onOpen={() => onOpen(page)} />;
  return (
    <div className="page-stack settings-list">
      <section className="topline"><div><h1>Settings</h1></div></section>
      {children}
      <section className="settings-backup-card" aria-label="Backup">
        <span className="settings-row-icon"><ShieldCheck aria-hidden="true" /></span>
        <div><strong>{demoActive ? "Sample log" : backup.title}</strong><small>{demoActive ? "Backup is off in demo mode" : backup.note}</small></div>
        {!demoActive && <Button aria-label="Save a backup" onClick={onSave}>Save</Button>}
      </section>
      <SettingsGroup title="Your training">{(["goals", "you", "defaults", "exercises"] as const).map(row)}</SettingsGroup>
      <SettingsGroup title="The app">{(["guide", "colors", "visible"] as const).map(row)}</SettingsGroup>
      <SettingsGroup title="Your data">{(["backup", "about"] as const).map(row)}</SettingsGroup>
    </div>
  );
}
