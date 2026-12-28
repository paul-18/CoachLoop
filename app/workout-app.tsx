"use client";

import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { EditorGate } from "./shell/editor-gate";
import { StorageStatus } from "./shell/storage-status";
import { AppScreens } from "./shell/app-screens";
import { AppDialogs } from "./shell/app-dialogs";
import { useShellModel } from "./shell/use-shell-model";
import { keyboardHeight } from "./pwa/keyboard-height";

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
      const keys = keyboardHeight(window, vv), keyboardUp = keys > 0;
      const inset = Math.max(0, Math.round((keyboardUp ? keys : window.innerHeight - vv.height) - vv.offsetTop));
      root.style.setProperty("--kb-inset", `${inset}px`);
      root.toggleAttribute("data-keyboard", keyboardUp);
      // With the keyboard up, iOS slides the page and everything fixed to its top behind the clock.
      root.style.setProperty("--vv-top", `${keyboardUp ? Math.max(0, Math.round(vv.offsetTop)) : 0}px`);
      // On launch from the Home Screen iOS reports a page shorter than the screen by the clock area.
      const installed = (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const missing = window.innerWidth < window.innerHeight ? window.screen.height - window.innerHeight : 0;
      root.style.setProperty("--launch-gap", `${installed && missing > 0 && missing < 100 ? missing : 0}px`);
    };
    // Turned with the keyboard up, iOS slides a pop-up half off the screen. Closing the keyboard keeps what was typed.
    let width = window.innerWidth, keyboardWasUp = false;
    const onTurn = () => {
      const turned = window.innerWidth !== width, field = document.activeElement;
      width = window.innerWidth;
      if (turned && keyboardWasUp && field instanceof HTMLElement && field.matches("input, textarea") && field.closest("[role=dialog], [role=alertdialog]")) field.blur();
    };
    const noteKeyboard = () => { if (window.innerWidth === width) keyboardWasUp = keyboardHeight(window, vv) > 0; };
    syncKbInset();
    window.addEventListener("resize", onTurn);
    vv.addEventListener("resize", noteKeyboard);
    window.addEventListener("resize", syncKbInset);
    vv.addEventListener("resize", syncKbInset);
    vv.addEventListener("scroll", syncKbInset);
    return () => {
      window.removeEventListener("resize", onTurn);
      vv.removeEventListener("resize", noteKeyboard);
      window.removeEventListener("resize", syncKbInset);
      vv.removeEventListener("resize", syncKbInset);
      vv.removeEventListener("scroll", syncKbInset);
      document.documentElement.removeAttribute("data-keyboard");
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
    <Toaster position="bottom-center" />
  </>;
}
