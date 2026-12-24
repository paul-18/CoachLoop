import { toast } from "sonner";
import type { WorkoutSession } from "../domain/training-types";
import { fitlogKeepsPrivate, fitlogOmissions, workoutToFitlogV3 } from "../interchange/fitlog";
import { copyText } from "./shared";

/** Says exactly what the copied block left out instead of reporting plain success. */
export async function copyWorkoutFitlog(workout: WorkoutSession) {
  if (!await copyText(workoutToFitlogV3(workout))) { toast.error("Could not copy FITLOG."); return; }
  const omitted = fitlogOmissions(workout);
  const kept = fitlogKeepsPrivate(workout) ? "Your own notes and session effort stay in the app." : "";
  if (!omitted.length) { toast.success("FITLOG copied", kept ? { description: kept } : undefined); return; }
  const shown = omitted.slice(0, 3).join("; ");
  toast.warning(`FITLOG copied without ${omitted.length === 1 ? "1 item" : `${omitted.length} items`}`, {
    description: `${shown}${omitted.length > 3 ? `; and ${omitted.length - 3} more` : ""}. Your saved workout still has everything.${kept ? ` ${kept}` : ""}`,
    duration: 10_000,
  });
}
