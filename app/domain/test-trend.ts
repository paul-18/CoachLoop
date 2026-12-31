import { benchmarkAttempts } from "./benchmarks";
import type { PinnedBenchmark } from "./training-types";

export type TestValue = { value: number; time: boolean; unit: string };

/** Reads the number out of a typed result: "24:30", "2:11.2", "14 strict reps", "225 lb". Null when there is no clear one. */
export function testValue(result: string): TestValue | null {
  // "82,5 kg" and "1,000 m" are one number each.
  const text = result.trim().replace(/(?<![\d.,])([1-9]\d{0,2}),(\d{3})(?![\d,])/g, "$1$2").replace(/(\d),(\d{1,2})(?![\d,])/g, "$1.$2");
  const clock = /^(?:(\d+):)?(\d{1,3}):(\d{2}(?:\.\d+)?)\b/.exec(text);
  if (clock) return Number(clock[3]) < 60 ? { value: Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]), time: true, unit: "s" } : null;
  // "22 min 30 sec", "1h 45m" and "1 hour 45" are one time.
  const hours = /^(\d+(?:\.\d+)?)\s*(?:h|hrs?|hours?)(?:\s*(\d{1,2})\s*(?:m|mins?|minutes?)?)?(?:\s*(\d{1,2})\s*(?:s|secs?|seconds?))?(?![a-z\d])/i.exec(text);
  if (hours) return { value: Number(hours[1]) * 3600 + Number(hours[2] ?? 0) * 60 + Number(hours[3] ?? 0), time: true, unit: "s" };
  const both = /^(\d+)\s*(?:m|mins?|minutes?)\s*(?:and\s*)?(\d{1,2}(?:\.\d+)?)\s*(?:s|secs?|seconds?)(?![a-z\d])/i.exec(text);
  if (both) return { value: Number(both[1]) * 60 + Number(both[2]), time: true, unit: "s" };
  const plain = /^(\d+(?:\.\d+)?)\s*([a-z%]*)/i.exec(text);
  // "3 x 5" and "10/12" hold two numbers, so no single one can be compared.
  if (!plain || /^\d+(?:\.\d+)?\s*(?:[x×/]|[-–]\s*\d)/i.test(text)) return null;
  const unit = plain[2]!.toLowerCase();
  if (/^(?:s|sec|secs|second|seconds)$/.test(unit)) return { value: Number(plain[1]), time: true, unit: "s" };
  if (/^(?:min|mins|minute|minutes)$/.test(unit)) return { value: Number(plain[1]) * 60, time: true, unit: "s" };
  return { value: Number(plain[1]), time: false, unit };
}

/** Results that were measured the same way as the latest one, oldest first. */
export function testPoints(item: PinnedBenchmark) {
  const attempts = benchmarkAttempts(item);
  const latest = attempts[0] ? testValue(attempts[0].result) : null;
  if (!latest) return [];
  return attempts
    .filter((attempt) => attempt.protocol.trim() === attempts[0]!.protocol.trim())
    .flatMap((attempt) => {
      const parsed = testValue(attempt.result);
      return parsed && parsed.time === latest.time && parsed.unit === latest.unit ? [{ date: attempt.date, value: parsed.value, result: attempt.result }] : [];
    })
    .reverse();
}

const amount = (value: number, time: boolean) => {
  const rounded = Number(value.toFixed(1));
  if (!time || rounded < 60) return `${rounded}${time ? " s" : ""}`;
  const minutes = Math.floor(rounded / 60);
  return `${minutes}:${String(Number((rounded - minutes * 60).toFixed(1))).padStart(2, "0")}`;
};
/** A hold is better when it lasts, so its time is never called faster or slower. */
export const isHold = (item: PinnedBenchmark) => /\b(?:plank|hold|hang|wall ?sit|l-?sit)/i.test(`${item.name} ${item.protocol}`);

/** What moved since the result before it: "52 s faster", "2 more". Empty when the two cannot be compared. */
export function testChange(item: PinnedBenchmark): string {
  const points = testPoints(item);
  if (points.length < 2) return "";
  const latest = points.at(-1)!, before = points.at(-2)!;
  const moved = latest.value - before.value;
  if (Math.abs(moved) < 0.05) return "Same as last time";
  const time = testValue(latest.result)!.time;
  const word = !time ? (moved > 0 ? "more" : "less") : isHold(item) ? (moved > 0 ? "longer" : "shorter") : moved < 0 ? "faster" : "slower";
  return `${amount(Math.abs(moved), time)} ${word}`;
}
