import assert from "node:assert/strict";
import test from "node:test";
import { activeGym, gymText, uniqueEquipment } from "../app/domain/gyms";
import { defaultState, makeCardio, makeWorkout, type TrainingState, type WorkoutSession } from "../app/domain/training-types";
import { cardioWeeks } from "../app/domain/progress-overview";
import { buildDemoState } from "../app/domain/demo-session";
import { hasVisibleSectionsForProgressTab } from "../app/views/progress-view";
import { makeOwnActivity } from "../app/views/own-activity";
import { mergeTrainingStates } from "../app/persistence/cloud-sync";

test("v232: each thing a gym has is kept once", () => {
  assert.equal(uniqueEquipment("Bike,bike, Bike rack,, BIKE"), "Bike, Bike rack");
  assert.equal(uniqueEquipment(""), "");
});

test("v232: a gym changed on the other copy stays picked, with its new contents", () => {
  const old = { id: "g", name: "Base gym", equipment: "Rack", updatedAt: "2026-12-20T10:00:00.000Z" };
  const changed = { ...old, equipment: "Rack, Cables", notes: "Busy", updatedAt: "2026-12-21T10:00:00.000Z" };
  const side = (gym: typeof old, at: string, equipment = gymText(gym)): TrainingState => {
    const base = defaultState();
    return { ...base, settingsUpdatedAt: at, settingsChangedAt: { "*": "2026-12-01T00:00:00.000Z", coachCheckIn: at, activeGymId: at }, settings: { ...base.settings, gyms: [gym], activeGymId: "g", coachCheckIn: { ...base.settings.coachCheckIn, equipment } } };
  };
  const phone = side(old, "2026-12-22T10:00:00.000Z"), backup = side(changed, "2026-12-21T10:00:00.000Z");
  for (const joined of [mergeTrainingStates(phone, backup), mergeTrainingStates(backup, phone)]) {
    assert.equal(activeGym(joined.settings)?.id, "g");
    assert.equal(joined.settings.coachCheckIn.equipment, "Base gym: Rack, Cables. Notes: Busy");
  }
  // Equipment typed by hand is not the gym's, so it is left alone.
  assert.equal(mergeTrainingStates(side(old, "2026-12-22T10:00:00.000Z", "Hotel: treadmill"), backup).settings.coachCheckIn.equipment, "Hotel: treadmill");
});

test("v232: something you only tick off does not make Cardio say time is missing", () => {
  const workout = (id: string, changes: object): WorkoutSession => ({ ...makeWorkout("lb", 90, id), date: "2026-12-29", status: "completed" as const, cardio: [{ ...makeCardio("other"), name: id, completed: true, ...changes }] });
  const timed = workout("Tennis", { actualDurationMin: 60 });
  const weeks = (other: object) => cardioWeeks({ ...defaultState(), workouts: [timed, workout("Stretch", other)] }, "2026-12-29")[0];
  assert.deepEqual([weeks({ tickOnly: true })?.measure, weeks({ tickOnly: true })?.incomplete], ["min", false]);
  // A real session without a time still says so.
  assert.equal(weeks({ notes: "Forgot the watch" })?.incomplete, true);
});

test("v232: typing the name of your own activity never renames its button", () => {
  const button = makeOwnActivity("Kayaking");
  const again = makeOwnActivity("KAYAKING ", [button], { svgSlug: "own-tennis" });
  assert.deepEqual([again.id, again.name, again.svgSlug], [button.id, "Kayaking", "own-tennis"]);
});

test("v232: with every Progress switch off, the Overview counts as empty; demo has its gym picked", () => {
  assert.equal(hasVisibleSectionsForProgressTab(["calendar"], "all"), false);
  assert.equal(hasVisibleSectionsForProgressTab(["calendar", "monthly"], "all"), true);
  assert.equal(activeGym(buildDemoState().settings)?.name, "City gym");
});
