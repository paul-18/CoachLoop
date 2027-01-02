import { useCallback, useEffect, useRef, useState } from "react";
import type { MainView } from "../views/shared";

const VALID_VIEWS = new Set<MainView>(["today", "history", "coach", "progress", "settings"]);
export const VIEW_TITLES: Record<MainView, string> = {
  today: "Today · Coach Loop",
  history: "History · Coach Loop",
  coach: "Coach · Coach Loop",
  progress: "Progress · Coach Loop",
  settings: "Settings · Coach Loop",
};

function initialViewFromLocation(): MainView {
  if (typeof window === "undefined") return "today";
  try {
    const param = new URLSearchParams(window.location.search).get("view") as MainView | null;
    if (param && VALID_VIEWS.has(param)) return param;
  } catch { /* Default to today if URL parsing fails. */ }
  return "today";
}

/** Places in Settings that other tabs can open. "home" is its front list. */
export type SettingsSection = "coach-profile" | "training-goals" | "backup" | "about" | "guide" | "home";

export type LeaveTodayInfo = { fromPopState?: boolean; targetView?: MainView };

export function useShellNavigation() {
  const [existingWorkoutRequest, setExistingWorkoutRequest] = useState<string | null>(null);
  const consumeExistingWorkoutRequest = useCallback(() => setExistingWorkoutRequest(null), []);
  const [view, setView] = useState<MainView>(initialViewFromLocation);
  const [bodyweightPromptOpen, setBodyweightPromptOpen] = useState(false);
  const [calendarRequest, setCalendarRequest] = useState(0);
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null);
  const consumeSettingsSection = useCallback(() => setSettingsSection(null), []);
  const consumeCalendarRequest = useCallback(() => setCalendarRequest(0), []);
  const skipScrollResetRef = useRef(false);
  const pendingScrollRef = useRef<number | null>(null);
  const onLeaveTodayRef = useRef<((info?: LeaveTodayInfo) => void) | null>(null);
  const setOnLeaveToday = useCallback((fn: ((info?: LeaveTodayInfo) => void) | null) => {
    onLeaveTodayRef.current = fn;
  }, []);
  const queuePendingScroll = useCallback((top: number | null) => {
    if (top !== null) {
      pendingScrollRef.current = top;
      skipScrollResetRef.current = true;
    }
  }, []);
  const pushEditorHistory = useCallback((viewContext: MainView = "today") => {
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      if (viewContext === "today") url.searchParams.delete("view");
      else url.searchParams.set("view", viewContext);
      const currentState = window.history.state as { editor?: boolean } | null;
      if (!currentState?.editor || (viewContext === "today" && window.location.search)) {
        window.history.pushState({ view: viewContext, editor: true }, "", `${url.pathname}${url.search}${url.hash}`);
      }
    } catch { /* Ignore history state errors in restricted test contexts. */ }
  }, []);

  useEffect(() => {
    let raf = 0;
    if (pendingScrollRef.current !== null) {
      const targetTop = pendingScrollRef.current;
      pendingScrollRef.current = null;
      skipScrollResetRef.current = false;
      raf = window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetTop, behavior: "instant" });
      });
    } else if (skipScrollResetRef.current) {
      skipScrollResetRef.current = false;
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    if (typeof document !== "undefined") {
      document.title = VIEW_TITLES[view] ?? "Coach Loop";
    }
    return () => { if (raf) window.cancelAnimationFrame(raf); };
  }, [view]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = (event: PopStateEvent) => {
      const next = initialViewFromLocation();
      const editorState = Boolean((event.state as { editor?: boolean } | null)?.editor);
      if (next !== "today" || !editorState) {
        onLeaveTodayRef.current?.({ fromPopState: true, targetView: next });
      }
      setView(next);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigateTab = useCallback((value: MainView, options?: { preserveCalendar?: boolean; preserveScroll?: boolean; scrollTop?: number | null; skipLeaveToday?: boolean }) => {
    if (!options?.preserveCalendar) setCalendarRequest(0);
    if (options?.scrollTop !== undefined && options.scrollTop !== null) {
      pendingScrollRef.current = options.scrollTop;
      skipScrollResetRef.current = true;
    } else if (options?.preserveScroll) {
      skipScrollResetRef.current = true;
    }
    if (value !== "today" && !options?.skipLeaveToday) onLeaveTodayRef.current?.();
    setView(value);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        if (value === "today") url.searchParams.delete("view");
        else url.searchParams.set("view", value);
        if (url.search !== window.location.search) {
          window.history.pushState({ view: value }, "", `${url.pathname}${url.search}${url.hash}`);
        }
      } catch { /* Ignore history state errors in restricted test contexts. */ }
    }
  }, []);
  const openSettingsSection = (section: SettingsSection) => {
    setSettingsSection(section);
    navigateTab("settings", { preserveScroll: true });
  };
  const openTrainingCalendar = () => {
    setCalendarRequest((value) => value + 1);
    navigateTab("progress", { preserveCalendar: true, preserveScroll: true });
  };
  // Keep direct view updates reflected in the URL; navigateTab writes synchronously.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      if (view === "today") url.searchParams.delete("view");
      else url.searchParams.set("view", view);
      if (url.search !== window.location.search) window.history.replaceState({ view }, "", `${url.pathname}${url.search}${url.hash}`);
    } catch { /* Ignore history state errors in restricted test contexts. */ }
  }, [view]);
  const returnTabToTop = (value: MainView) => {
    if (value !== view) return;
    setCalendarRequest(0);
    if (value === "settings") setSettingsSection("home");
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  return { existingWorkoutRequest, setExistingWorkoutRequest, consumeExistingWorkoutRequest, view, setView, bodyweightPromptOpen, setBodyweightPromptOpen, calendarRequest, setCalendarRequest, settingsSection, consumeSettingsSection, openSettingsSection, openTrainingCalendar, consumeCalendarRequest, navigateTab, returnTabToTop, setOnLeaveToday, queuePendingScroll, pushEditorHistory };
}
