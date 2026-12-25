"use client";
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { benchmarkAttempts, benchmarkDueDate } from "../domain/benchmarks";
import { testChange, testPoints } from "../domain/test-trend";
import type { PinnedBenchmark } from "../domain/training-types";
import { formatDate } from "./shared";

function TestLine({ item }: { item: PinnedBenchmark }) {
  const points = testPoints(item);
  if (points.length < 2) return null;
  const values = points.map((point) => point.value);
  const low = Math.min(...values), high = Math.max(...values);
  const from = Date.parse(points[0]!.date), to = Date.parse(points.at(-1)!.date);
  const at = points.map((point) => ({ x: 8 + (to > from ? (Date.parse(point.date) - from) / (to - from) : 0.5) * 284, y: high > low ? 62 - ((point.value - low) / (high - low)) * 50 : 37 }));
  return <figure className="test-line">
    <svg viewBox="0 0 300 74" role="img" aria-label={`${item.name}, oldest first: ${points.map((point) => `${point.result} on ${formatDate(point.date)}`).join(", ")}`}>
      <polyline points={at.map((point) => `${point.x},${point.y}`).join(" ")} />
      {at.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r={index === at.length - 1 ? 6 : 4.5} />)}
    </svg>
    <figcaption><span>{formatDate(points[0]!.date)}</span><span>{formatDate(points.at(-1)!.date)}</span></figcaption>
  </figure>;
}

/** One test on one line. Opening it shows how it has moved, every result, and any editing the page allows. */
export function TestCard({ item, note, action, children }: { item: PinnedBenchmark; /** Shown under the name instead of the last date. */ note?: string; action?: (attempt: { id: string; date: string }) => ReactNode; children?: ReactNode }) {
  const attempts = benchmarkAttempts(item);
  const change = testChange(item);
  const due = benchmarkDueDate(item);
  return <details className="test-card">
    <summary>
      <span className="test-card-name"><strong>{item.name}</strong><small>{note ?? (attempts[0] ? formatDate(attempts[0].date) : "No result yet")}</small></span>
      {attempts[0] && <span className="test-card-result"><b>{attempts[0].result}</b>{change && <small>{change}</small>}</span>}
      <ChevronDown aria-hidden="true" />
    </summary>
    <div className="test-card-body">
      {(item.protocol || due) && <p>{[item.protocol, due ? `Test again ${formatDate(due)}` : ""].filter(Boolean).join(" · ")}</p>}
      <TestLine item={item} />
      {attempts.length > 0 && <ul>{attempts.map((attempt) => <li key={attempt.id}><span>{formatDate(attempt.date)}{attempt.protocol !== item.protocol && attempt.protocol ? <small>{attempt.protocol}</small> : null}</span><b>{attempt.result}</b>{action?.(attempt)}</li>)}</ul>}
      {children}
    </div>
  </details>;
}
