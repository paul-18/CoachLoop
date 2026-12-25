import type { ExerciseMemory } from "../domain/exercise-memory";
import { formatDate } from "./shared";

/** Earlier results shown inside the exercise, so nothing covers the sets being logged. */
export function ExerciseMemoryCard({ id, name, memory }: { id: string; name: string; memory: ExerciseMemory }) {
  const { rows, trend } = memory;
  return (
    <section id={id} className="exercise-memory" aria-label={`${name} recent results`}>
      <table>
        <thead><tr><th scope="col">Date</th><th scope="col">Result</th><th scope="col">RPE</th><th scope="col">RIR</th></tr></thead>
        {rows.map((row, rowIndex) => (
          <tbody key={`${row.date}-${rowIndex}`}>
            {row.lines.map((line, index) => (
              <tr key={index}>
                {index === 0 && <th scope="rowgroup" rowSpan={row.lines.length}>{formatDate(row.date)}</th>}
                <td>{line.text}</td><td>{line.rpe || "—"}</td><td>{line.rir || "—"}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      {trend && <p className="exercise-memory-trend">{trend.help ? `${Math.abs(trend.delta)} ${trend.unit} ${trend.delta > 0 ? "less" : "more"} help` : `${trend.delta > 0 ? "+" : "−"}${Math.abs(trend.delta)} ${trend.unit}`} since {formatDate(trend.since)} <span>at the same reps</span></p>}
      {rows[0]?.note && <p className="exercise-memory-note">Last note: {rows[0].note}</p>}
    </section>
  );
}
