import { useState } from "react";
import { ChevronDown, Share, Smartphone, X } from "lucide-react";

const CLOSED_KEY = "coach-loop-install-card";

/** iPhone and iPad browsers answer false here, and true once the app is opened from its Home Screen icon. Other devices do not answer, or have no touch screen. */
export const inIphoneBrowser = () => typeof navigator !== "undefined"
  && (navigator as Navigator & { standalone?: boolean }).standalone === false && navigator.maxTouchPoints > 1;

const wasClosed = () => { try { return localStorage.getItem(CLOSED_KEY) === "closed"; } catch { return false; } };

/** The browser and the installed app each keep their own log, so someone who already has one needs a backup to move it. */
export function InstallSteps({ hasLog, onBackup }: { hasLog: boolean; onBackup?: () => void }) {
  return <div className="install-steps">
    {hasLog && <p>The new app starts empty. Save a backup here first, then restore it there.</p>}
    {hasLog && onBackup && <button type="button" className="start-second" onClick={onBackup}>Save a backup first</button>}
    <ol>
      <li>In Safari, tap <Share aria-hidden="true" /> <strong>Share</strong>. Not there? Open the menu beside the address (three lines or <strong>•••</strong>) and tap <strong>Share</strong>.</li>
      <li>Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong>. Not there? Scroll down, or tap <strong>View More</strong>.</li>
      <li>Open Coach Loop from its new icon.</li>
    </ol>
    {!hasLog && <p>The new app keeps its own log, so it is best to do this before your first workout.</p>}
  </div>;
}

/** Shown on Today in an iPhone browser. Closing it is remembered on this device. */
export function InstallCard({ hasLog, onBackup }: { hasLog: boolean; onBackup: () => void }) {
  const [shown, setShown] = useState(() => inIphoneBrowser() && !wasClosed());
  const [open, setOpen] = useState(false);
  if (!shown) return null;
  const close = () => {
    try { localStorage.setItem(CLOSED_KEY, "closed"); } catch { /* Private browsing: it stays closed until the page is reloaded. */ }
    setShown(false);
  };
  return <section className="install-card" aria-label="Add to Home Screen">
    <div className="install-card-head">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Smartphone aria-hidden="true" />
        <span><strong>Use it like an app</strong><small>Add it to your Home Screen</small></span>
        <ChevronDown aria-hidden="true" />
      </button>
      <button type="button" aria-label="Close and keep using the browser" onClick={close}><X aria-hidden="true" /></button>
    </div>
    {open && <InstallSteps hasLog={hasLog} onBackup={onBackup} />}
  </section>;
}
