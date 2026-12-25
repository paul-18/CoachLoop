import { isCrossfit } from "./crossfit";
import { usualActivityTypes } from "./exercise-suggestions";
import { DEFAULT_QUICK_LOG_ACTIVITIES, QUICK_LOG_OPTIONS, STARTER_QUICK_LOG_ACTIVITIES, type AppSettings, type QuickLogButton, type WorkoutSession } from "./training-types";

export const ACTIVITY_BUTTONS: ReadonlyArray<{ type: QuickLogButton; label: string }> = QUICK_LOG_OPTIONS.flatMap<{ type: QuickLogButton; label: string }>((option) => option.type === "circuit" ? [option, { type: "crossfit", label: "CrossFit" }] : [option]);
const known = (list: readonly QuickLogButton[]) => list.filter((type) => ACTIVITY_BUTTONS.some((option) => option.type === type));
type Choices = Pick<AppSettings, "quickLogActivities" | "hiddenActivities">;

/** The buttons someone pinned. A list the app filled in by itself does not count. */
export function pinnedButtons({ quickLogActivities: list, hiddenActivities }: Choices): QuickLogButton[] {
  if (!list) return [];
  const own = list.join();
  if (hiddenActivities === undefined && (own === STARTER_QUICK_LOG_ACTIVITIES.join() || own === DEFAULT_QUICK_LOG_ACTIVITIES.join())) return [];
  return known(list);
}
export const hiddenButtons = ({ hiddenActivities }: Choices): QuickLogButton[] => known(hiddenActivities ?? []);

/** Pinned and hidden never overlap. */
export const withPinned = <T extends Choices>(settings: T, pinned: readonly QuickLogButton[]): T =>
  ({ ...settings, quickLogActivities: [...pinned], hiddenActivities: hiddenButtons(settings).filter((type) => !pinned.includes(type)) });
export const withHidden = <T extends Choices>(settings: T, hidden: readonly QuickLogButton[]): T =>
  ({ ...settings, quickLogActivities: pinnedButtons(settings).filter((type) => !hidden.includes(type)), hiddenActivities: [...hidden] });
export const withPinToggled = <T extends Choices>(settings: T, type: QuickLogButton): T => {
  const pinned = pinnedButtons(settings);
  return withPinned(settings, pinned.includes(type) ? pinned.filter((item) => item !== type) : [...pinned, type]);
};

/** Pinned first, then what is used most. The rest keeps its order. */
export function buttonOrder(settings: Choices, workouts: readonly WorkoutSession[]): { first: QuickLogButton[]; rest: QuickLogButton[]; hidden: QuickLogButton[] } {
  const hidden = hiddenButtons(settings);
  const crossfit = workouts.filter((workout) => workout.status === "completed" && workout.cardio.some(isCrossfit)).length > 1;
  const used = known([...(crossfit ? ["crossfit" as const] : []), ...usualActivityTypes(workouts) as QuickLogButton[]]);
  // Nothing pinned and nothing logged yet: the four a new log starts with.
  const start = settings.quickLogActivities?.join() === STARTER_QUICK_LOG_ACTIVITIES.join() ? STARTER_QUICK_LOG_ACTIVITIES : [];
  const chosen = [...new Set([...pinnedButtons(settings), ...used])];
  const first = (chosen.length ? chosen : start).filter((type) => !hidden.includes(type));
  return { first, hidden, rest: ACTIVITY_BUTTONS.map((option) => option.type).filter((type) => !first.includes(type) && !hidden.includes(type)) };
}
