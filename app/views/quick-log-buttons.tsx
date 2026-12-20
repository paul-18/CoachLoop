import { useState, type ComponentType } from "react";
import { Activity, Backpack, Bike, Dumbbell, Footprints, Grid2x2, Mountain, Pin, PinOff, RotateCcw, Waves } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DEFAULT_QUICK_LOG_ACTIVITIES, QUICK_LOG_OPTIONS, type AppSettings, type CardioEntry, type QuickLogActivityType } from "../domain/training-types";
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

const ALL_ACTIVITY_OPTIONS: ReadonlyArray<{ type: CardioEntry["activityType"]; label: string; pinnable: boolean }> = [
  ...QUICK_LOG_OPTIONS.map((option) => ({ ...option, pinnable: true })),
  { type: "other", label: "Other", pinnable: false },
];

export function QuickLogButtons({
  settings,
  disabled,
  onChoose,
  onTogglePin,
}: {
  settings: AppSettings;
  disabled: boolean;
  onChoose: (type: CardioEntry["activityType"]) => void;
  onTogglePin?: (type: QuickLogActivityType) => void;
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
            Choose your quick-log activities in Settings → Appearance &amp; quick log.{" "}
            <button type="button" className="min-h-11 font-bold text-[var(--lime)] underline" onClick={() => setMoreOpen(true)} disabled={disabled}>
              All sports
            </button>
          </p>
        )}
      </div>
      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto border-white/10 bg-[#171916] text-white sm:max-w-md">
          <DialogHeader>
            <DialogTitle>All sports</DialogTitle>
            <DialogDescription className="text-white/60">
              Tap any activity to log it now, or pin shortcuts to Today.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 pt-1">
            {ALL_ACTIVITY_OPTIONS.map((option) => {
              const Icon = option.type === "other" ? Activity : icons[option.type as QuickLogActivityType];
              const isPinned = option.pinnable && selected.includes(option.type as QuickLogActivityType);
              return (
                <div key={option.type} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.025] p-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11 flex-1 justify-start gap-2.5 text-left text-white hover:bg-white/10"
                    disabled={disabled}
                    onClick={() => {
                      setMoreOpen(false);
                      onChoose(option.type);
                    }}
                  >
                    <Icon className="size-4 shrink-0 text-[var(--lime)]" />
                    <span>{option.label}</span>
                  </Button>
                  {option.pinnable && onTogglePin && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`${isPinned ? "Unpin" : "Pin"} ${option.label}`}
                      aria-pressed={isPinned}
                      className={`min-h-11 min-w-11 shrink-0 ${isPinned ? "text-[var(--lime)]" : "text-white/55 hover:text-white"}`}
                      onClick={() => onTogglePin(option.type as QuickLogActivityType)}
                    >
                      {isPinned ? <Pin className="size-4" /> : <PinOff className="size-4" />}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
