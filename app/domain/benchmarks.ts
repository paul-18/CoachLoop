import { localDate, timestampMs, type PinnedBenchmark } from "./training-types";

export function benchmarkAttempts(item: PinnedBenchmark) {
  const deletedIds = new Set(item.deletedAttemptIds ?? []);
  const attempts = [...(item.attempts ?? [])].filter((entry) => !deletedIds.has(entry.id));
  if (item.result && item.testedOn && !attempts.some((entry) => entry.result === item.result && entry.date === item.testedOn)) {
    const legacyId = `legacy-${item.id}-${item.testedOn}`;
    if (!deletedIds.has(legacyId)) {
      attempts.push({ id: legacyId, date: item.testedOn, result: item.result, protocol: item.protocol, updatedAt: item.updatedAt });
    }
  }
  return attempts.sort((a, b) => b.date.localeCompare(a.date) || timestampMs(b.updatedAt) - timestampMs(a.updatedAt) || b.id.localeCompare(a.id));
}

export function benchmarkDueDate(item: PinnedBenchmark): string | null {
  if (!item.testedOn || !item.retestDays || item.deletedAt) return null;
  const date = new Date(`${item.testedOn}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  date.setUTCDate(date.getUTCDate() + item.retestDays);
  return date.toISOString().slice(0, 10);
}

export function pendingRetests(items: PinnedBenchmark[], today = localDate()) {
  const horizon = new Date(`${today}T12:00:00Z`);
  horizon.setUTCDate(horizon.getUTCDate() + 14);
  const until = horizon.toISOString().slice(0, 10);
  return items.flatMap((item) => {
    const due = benchmarkDueDate(item);
    return due && due <= until ? [{ item, due }] : [];
  }).sort((a, b) => a.due.localeCompare(b.due));
}
