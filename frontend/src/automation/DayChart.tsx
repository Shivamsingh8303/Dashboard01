import { useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Days } from "./shared/api.ts";

const dayName = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** The next round number that is easy to halve: 2, 4, 10, 20, 40, 100 and so on. */
function roundUp(n: number): number {
  const ten = 10 ** Math.floor(Math.log10(Math.max(n, 1)));
  return [2, 4, 10].map((x) => x * ten).find((x) => x >= n)!;
}

/** One line over the days. Point at a day, or use the arrow keys, to read its number. */
export function DayChart({ days, unit, colour }: { days: Days; unit: [one: string, many: string]; colour: string }) {
  const [at, setAt] = useState<number | null>(null);
  const top = roundUp(Math.max(...days.map((d) => d.count)));
  const x = (i: number) => (days.length > 1 ? (i / (days.length - 1)) * 100 : 50);
  const y = (count: number) => 100 - (count / top) * 100;
  const line = days.map((d, i) => `${i ? "L" : "M"}${x(i)} ${y(d.count)}`).join("");
  const label = (n: number) => `${n.toLocaleString("en-IN")} ${unit[n === 1 ? 0 : 1]}`;
  const best = days.reduce((a, b) => (b.count > a.count ? b : a));

  function point(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.max(0, Math.min(days.length - 1, Math.round(((e.clientX - box.left) / box.width) * (days.length - 1)))));
  }
  function key(e: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setAt(Math.max(0, Math.min(days.length - 1, (at ?? days.length - 1) + (at === null ? 0 : step))));
  }
  return (
    <div className="day-chart" style={{ "--colour": colour } as CSSProperties}>
      <div className="day-scale" aria-hidden>{[top, top / 2, 0].map((n) => <span key={n}>{n.toLocaleString("en-IN")}</span>)}</div>
      <div className="day-plot" role="img" tabIndex={0} aria-label={`${label(days.reduce((n, d) => n + d.count, 0))} from ${dayName(days[0]!.day)} to ${dayName(days.at(-1)!.day)}. Most on ${dayName(best.day)}: ${best.count}.`}
        onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          <path className="day-area" d={`${line}L${x(days.length - 1)} 100L${x(0)} 100Z`} />
          <path className="day-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {at !== null && (
          <>
            <i className="day-at" style={{ left: `${x(at)}%` }} /><i className="day-dot" style={{ left: `${x(at)}%`, top: `${y(days[at]!.count)}%` }} />
            <p className="tip" role="status" style={{ left: `${Math.min(88, Math.max(12, x(at)))}%` }}><strong>{label(days[at]!.count)}</strong> {dayName(days[at]!.day)}</p>
          </>
        )}
      </div>
      <div className="day-names" aria-hidden>{[0, Math.floor((days.length - 1) / 2), days.length - 1].map((i) => <span key={i}>{dayName(days[i]!.day)}</span>)}</div>
    </div>
  );
}
