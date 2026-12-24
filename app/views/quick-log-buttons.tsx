import { useState, type ComponentType } from "react";
import { Activity, Backpack, Bike, Dumbbell, Footprints, Grid2x2, Mountain, RotateCcw, Waves } from "lucide-react";
import { DEFAULT_QUICK_LOG_ACTIVITIES, QUICK_LOG_OPTIONS, type AppSettings, type CardioEntry, type QuickLogActivityType, type WorkoutSession } from "../domain/training-types";
import { AddActivityDialog } from "./add-activity";
import { GrapplingIcon, RunningIcon, SoccerBallIcon, SwimmingIcon, YogaIcon } from "./sport-icons";

const icons: Record<QuickLogActivityType, ComponentType<{ className?: string }>> = {
  run: RunningIcon,
  walk: Footprints,
  hike: Mountain,
  swim: SwimmingIcon,
  bike: Bike,
  row: Waves,
  ruck: Backpack,
  circuit: RotateCcw,
  force: Dumbbell,
  soccer: SoccerBallIcon,
  grappling: GrapplingIcon,
  yoga: YogaIcon,
  water_polo: Waves,
  mobility: Activity,
};

export function QuickLogButtons({
  settings,
  workouts = [],
  disabled,
  onChoose,
  onTogglePin,
  onHyrox,
}: {
  settings: AppSettings;
  workouts?: readonly WorkoutSession[];
  disabled: boolean;
  onChoose: (type: CardioEntry["activityType"]) => void;
  onTogglePin?: (type: QuickLogActivityType) => void;
  onHyrox?: () => void;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const selected = settings.quickLogActivities ?? DEFAULT_QUICK_LOG_ACTIVITIES;
  return (
    <>
      <div className="quick-grid">
        {selected.map((type) => {
          const option = QUICK_LOG_OPTIONS.find((item) => item.type === type);
          if (!option) return null;
          const Icon = icons[type];
          return (
            <button type="button" key={type} onClick={() => onChoose(type)} disabled={disabled}>
              <Icon />
              <span>{option.label}</span>
            </button>
          );
        })}
        {selected.length > 0 && (
          <button
            type="button"
            className="quick-more-button"
            aria-label="All sports"
            onClick={() => setMoreOpen(true)}
            disabled={disabled}
          >
            <Grid2x2 />
            <span>All sports</span>
          </button>
        )}
        {!selected.length && (
          <p className="col-span-full text-sm text-white/60">
            Choose your quick-log activities in Settings → What shows on screen.{" "}
            <button type="button" className="min-h-11 font-bold text-[var(--lime)] underline" onClick={() => setMoreOpen(true)} disabled={disabled}>
              All sports
            </button>
          </p>
        )}
      </div>
      <AddActivityDialog open={moreOpen} onOpenChange={setMoreOpen} workouts={workouts} iconStyle={settings.exerciseIconStyle ?? "light"} disabled={disabled} onChoose={onChoose} pinned={selected} onTogglePin={onTogglePin} onHyrox={onHyrox} />
    </>
  );
}
