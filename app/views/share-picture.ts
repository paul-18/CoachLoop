import { toast } from "sonner";
import { savesWithShareSheet } from "./shared";

export function downloadPicture(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Call it straight from a tap: iOS opens the share sheet only then. */
export async function sharePicture(file: File) {
  // Only the picture: with a title, Copy in the share sheet pasted the name instead.
  if (!navigator.share || !navigator.canShare?.({ files: [file] })) { downloadPicture(file); return; }
  try { await navigator.share({ files: [file] }); }
  catch (error) { if (!(error instanceof Error && error.name === "AbortError")) toast.error(savesWithShareSheet() ? "Sharing did not open. Try again." : "Sharing did not open. Use Save image instead."); }
}
