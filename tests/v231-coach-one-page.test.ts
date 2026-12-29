import assert from "node:assert/strict";
import test from "node:test";
import { equipmentList, GYM_EQUIPMENT, GYM_GROUPS, gymText, mergeGyms, toggleEquipment } from "../app/domain/gyms";
import { defaultState } from "../app/domain/training-types";
import { storedStateBoundary } from "../app/persistence/training-validation";

test("v231: every gym item is listed once and keeps the names saved gyms already use", () => {
  assert.equal(new Set(GYM_EQUIPMENT.map((item) => item.toLowerCase())).size, GYM_EQUIPMENT.length);
  assert.equal(GYM_EQUIPMENT.length, 26);
  assert.equal(GYM_GROUPS.length, 4);
  for (const old of ["Barbell", "Rack", "Bench", "Dumbbells", "Kettlebells", "Cables", "Machines", "Pull-up bar", "Bands", "Treadmill", "Bike", "Rower", "Sled", "Pool"]) assert.ok(GYM_EQUIPMENT.includes(old), old);
  // A comma would split one item into two.
  for (const item of GYM_EQUIPMENT) assert.deepEqual(equipmentList(toggleEquipment("", item)), [item]);
});

test("v231: own notes go to the AI, and a gym without them reads as before", () => {
  const gym = { id: "g", name: "Base gym", equipment: "Rack" };
  assert.equal(gymText(gym), "Base gym: Rack");
  assert.equal(gymText({ ...gym, notes: "  " }), "Base gym: Rack");
  assert.equal(gymText({ ...gym, notes: "Busy after 5 pm,\nno dropping weights" }), "Base gym: Rack. Notes: Busy after 5 pm, no dropping weights");
  assert.equal(gymText({ ...gym, equipment: "", notes: "Small" }), "Base gym. Notes: Small");
});

test("v231: notes are kept in a backup and when two copies are joined; old gyms still load", () => {
  const state = defaultState();
  const old = { id: "a", name: "Home", equipment: "Bands" }, noted = { ...old, notes: "Low ceiling", updatedAt: "2026-12-29T10:00:00.000Z" };
  const read = (gyms: unknown[]) => storedStateBoundary.parse(JSON.parse(JSON.stringify({ ...state, settings: { ...state.settings, gyms } }))).settings.gyms;
  assert.deepEqual(read([old]), [old]);
  assert.deepEqual(read([noted]), [noted]);
  assert.throws(() => read([{ ...old, notes: 5 }]));
  assert.equal(mergeGyms({ gyms: [old] }, { gyms: [noted] }).gyms?.[0].notes, "Low ceiling");
});
