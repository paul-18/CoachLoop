"use client";

import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { EditorGate } from "./shell/editor-gate";
import { StorageStatus } from "./shell/storage-status";
import { AppScreens } from "./shell/app-screens";
import { AppDialogs } from "./shell/app-dialogs";
import { useShellModel } from "./shell/use-shell-model";

export default function CoachLoop() {
  return <EditorGate><WorkoutApp /></EditorGate>;
}

/** Composition only: persistence, navigation and workout ownership live in controllers. */
function WorkoutApp() {
  const model = useShellModel();
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const syncKbInset = () => {
      const root = document.documentElement;
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      root.style.setProperty("--kb-inset", `${inset}px`);
      // With the keyboard up, iOS slides the page and everything fixed to its top behind the clock.
      const keyboardUp = window.innerHeight - vv.height > 120 && vv.scale === 1;
      root.style.setProperty("--vv-top", `${keyboardUp ? Math.max(0, Math.round(vv.offsetTop)) : 0}px`);
      // On launch from the Home Screen iOS reports a page shorter than the screen by the clock area.
      const installed = (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const missing = window.innerWidth < window.innerHeight ? window.screen.height - window.innerHeight : 0;
      root.style.setProperty("--launch-gap", `${installed && missing > 0 && missing < 100 ? missing : 0}px`);
    };
    syncKbInset();
    window.addEventListener("resize", syncKbInset);
    vv.addEventListener("resize", syncKbInset);
    vv.addEventListener("scroll", syncKbInset);
    return () => {
      window.removeEventListener("resize", syncKbInset);
      vv.removeEventListener("resize", syncKbInset);
      vv.removeEventListener("scroll", syncKbInset);
      for (const name of ["--kb-inset", "--vv-top", "--launch-gap"]) document.documentElement.style.removeProperty(name);
    };
  }, []);
  const { ready, loadError, busy } = model.persistence;
  if (!ready || busy || model.updating) {
    return <StorageStatus ready={ready} loadError={loadError} updating={model.updating} />;
  }
  return <>
    <AppScreens model={model} />
    <AppDialogs model={model} />
    <Toaster position="top-center" />
  </>;
}
