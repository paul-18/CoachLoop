import assert from "node:assert/strict";
import test from "node:test";
import { GUIDE_GROUPS, guideTopic, searchGuide } from "../app/domain/guide";

test("guide: every topic is listed once, has steps and can be shown", () => {
  const ids = GUIDE_GROUPS.flatMap((group) => group.topics);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) {
    const topic = guideTopic(id);
    assert.ok(topic.steps.length >= 2, id);
    assert.ok(topic.tour?.stops.length, id);
    assert.ok(topic.tour!.stops.at(-1)!.look, `${id}: the last stop waits for Done`);
  }
});

test("guide: search finds topics by the words people use", () => {
  const first = (query: string) => searchGuide(query)[0]?.id;
  assert.equal(first("kg"), "units");
  assert.equal(first("new phone"), "phone");
  assert.equal(first("ChatGPT"), "ai");
  assert.equal(first("sick"), "streak");
  assert.equal(first("Superset"), "superset");
  assert.equal(first("warm-up"), "set");
  assert.deepEqual(searchGuide("   "), []);
  assert.deepEqual(searchGuide("zebra"), []);
});
