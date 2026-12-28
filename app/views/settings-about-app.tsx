"use client";
import { useEffect, useState } from "react";
import { ChevronDown, ExternalLink, FlaskConical, HardDrive, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { APP_RELEASE, APP_VERSION, APP_VERSION_SHORT, RELEASES_URL, WHATS_NEW } from "../app-release";
import { clearRedownloadableFiles } from "../pwa/free-space";
import { useStorageHealth } from "../pwa/use-storage-health";
import { InstallSteps } from "./install-card";
import { SettingsGroup } from "./settings-parts";

export type AppUpdateProps = {
  offlineReady: "checking" | "ready" | "failed"; updateReady: boolean; release: string | null; updateStatus?: string | null; updateBlocked?: boolean;
  onCheckUpdates?: () => Promise<"update-ready" | "up-to-date" | void>; onApplyUpdate?: () => Promise<void>; onEnterDemo?: () => void;
};

const megabytes = (bytes: number) => `${(bytes / 1_048_576).toFixed(1)} MB`;

export function SettingsAboutApp({ offlineReady, updateReady, release, updateStatus, updateBlocked, onCheckUpdates, onApplyUpdate, demoActive, onEnterDemo, hasLog = false }: AppUpdateProps & { demoActive: boolean; hasLog?: boolean }) {
  const { health, refresh: refreshStorageHealth } = useStorageHealth();
  const [updateNotice, setUpdateNotice] = useState("");
  const [installed, setInstalled] = useState(false);
  // Read after mounting, so the first paint is the same everywhere.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true); }, []);
  const freeSpace = async () => {
    try {
      const removed = await clearRedownloadableFiles(release);
      await refreshStorageHealth(false);
      toast.success(removed ? "Downloaded drawings and old app files removed" : "Nothing to remove", { description: "Your workouts and recovery copies are untouched. Drawings download again when you see them online." });
    } catch { toast.error("Files could not be removed. Your log is unchanged."); }
  };
  return <>
      <section className="settings-panel">
        <h2 className="settings-page-title">Coach Loop {APP_VERSION_SHORT}</h2>
        <p className="text-sm text-white/60">{offlineReady === "ready" ? "Ready to use offline." : offlineReady === "failed" ? "Offline files could not be prepared yet. Open the app while online and try again." : "Preparing offline files…"}</p>
        <p className="mt-1 text-xs text-white/60">Version {APP_VERSION} · build {APP_RELEASE.slice(1)}{release ? ` (${release.split(":").at(-1)?.slice(0, 8)})` : ""}</p>
        <div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" disabled={!onCheckUpdates} title={!onCheckUpdates ? (demoActive ? "Updates are managed from your real log" : "Update checking unavailable") : undefined} onClick={() => void onCheckUpdates?.().then(result => setUpdateNotice(result === "update-ready" || (result === undefined && updateReady) ? "Update downloaded — use Restart to update" : "You're up to date")).catch(() => setUpdateNotice("Update check failed; try again while online."))}>Check updates</Button>{updateReady && <Button disabled={updateBlocked || !onApplyUpdate} onClick={() => void onApplyUpdate?.().catch(error => toast.error(error instanceof Error ? error.message : "Update failed; try again"))}>Restart to update</Button>}</div>
        {updateNotice && !updateReady && <p role="status" aria-live="polite" className="mt-2 text-sm text-white/65">{updateNotice}</p>}
        {updateReady && <p className="mt-2 text-sm text-white/65">Update downloaded. Finish your workout, save and close any editor, then restart here. Close any other Coach Loop copy in Safari or the Home Screen app first.</p>}
        {updateStatus && <p role="status" className="mt-2 text-sm text-white/75">{updateStatus}</p>}
      </section>
      <section className="settings-panel whats-new" aria-labelledby="whats-new">
        <h3 id="whats-new">What’s new</h3>
        <ul>{WHATS_NEW.map(({ build, version, text }) => <li key={build}><strong>{version}</strong><span>{text}</span></li>)}</ul>
        <a href={RELEASES_URL} target="_blank" rel="noopener noreferrer">All updates on GitHub <ExternalLink aria-hidden="true" /></a>
      </section>
      <SettingsGroup>
        {!installed && <details className="settings-row-details"><summary className="settings-row"><span className="settings-row-icon"><Smartphone aria-hidden="true" /></span><span className="settings-row-label">Install on iPhone</span><ChevronDown aria-hidden="true" /></summary><div><InstallSteps hasLog={hasLog} /></div></details>}
        {onEnterDemo && !demoActive && <details className="settings-row-details"><summary className="settings-row"><span className="settings-row-icon"><FlaskConical aria-hidden="true" /></span><span className="settings-row-label">Look around with sample data</span><ChevronDown aria-hidden="true" /></summary><div><p className="text-sm leading-6 text-white/65">Opens sample workouts in this window. Your saved log is not changed. Exit demo, or refresh the page, to come back. Changes are discarded when you exit or refresh.</p><Button type="button" variant="outline" className="mt-3" onClick={onEnterDemo}>Explore a sample log</Button></div></details>}
        <details className="settings-row-details"><summary className="settings-row"><span className="settings-row-icon"><HardDrive aria-hidden="true" /></span><span className="settings-row-label">Storage</span>{health.usage !== undefined && <span className="settings-row-value">{megabytes(health.usage)}</span>}<ChevronDown aria-hidden="true" /></summary><div className="space-y-2 text-sm leading-6 text-white/65"><p>{health.persisted === true ? "This device is set to keep your log." : health.persisted === false ? "This device may clear storage, so keep a backup." : "Storage status is not available, so keep a backup."}</p><p>Low on space? Remove drawings and files from old versions. Your log is not affected.</p><Button type="button" variant="outline" onClick={() => void freeSpace()}>Free up space</Button></div></details>
      </SettingsGroup>
  </>;
}
