import { useEffect, useState } from "react";

type SaveStatus = "saving" | "saved" | "error";
const WORTH_SAYING_MS = 2000;

/** Every keystroke saves in a blink. Only a save that is really taking long is worth a word in the bar. */
export function useSteadySaveStatus(status: SaveStatus): SaveStatus {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (status !== "saving") return;
    const timer = setTimeout(() => setSlow(true), WORTH_SAYING_MS);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [status]);
  return status === "saving" && !slow ? "saved" : status;
}
