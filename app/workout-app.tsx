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
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      document.documentElement.style.setProperty("--kb-inset", `${inset}px`);
    };
    syncKbInset();
    vv.addEventListener("resize", syncKbInset);
    vv.addEventListener("scroll", syncKbInset);
    return () => {
      vv.removeEventListener("resize", syncKbInset);
      vv.removeEventListener("scroll", syncKbInset);
      document.documentElement.style.removeProperty("--kb-inset");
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
