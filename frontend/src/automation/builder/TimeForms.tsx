import { newSchedule, nextTime, CLOCK, WEEKDAYS, type Schedule } from "../shared/schedule.ts";
import type { BoxData, TimeUnit } from "../shared/flow.ts";
import { Field, when } from "../ui.tsx";
import type { Props } from "./BoxForm.tsx";
import { TextWithWords } from "./TextWithWords.tsx";

/** The part of the Start box for a workflow that starts by the clock. */
export function ScheduleForm({ data, set }: Pick<Props<"trigger">, "data" | "set">) {
  const now = data.when ?? newSchedule();
  const change = (part: Partial<Schedule>) => set({ when: { ...now, ...part } });
  const next = CLOCK.test(now.at) ? nextTime(now, new Date()) : null;
  return (
    <>
      <Field label="How often">
        {(id) => (
          <select id={id} value={now.every} onChange={(e) => change({ every: e.target.value as Schedule["every"] })}>
            <option value="day">every day</option>
            <option value="week">on some days of the week</option>
            <option value="month">once a month</option>
          </select>
        )}
      </Field>
      {now.every === "week" && (
        <fieldset>
          <legend>On</legend>
          <div className="row">
            {/* The week starts on Monday here. */}
            {[1, 2, 3, 4, 5, 6, 0].map((d) => <label key={d} className="check"><input type="checkbox" checked={now.days.includes(d)} onChange={(e) => change({ days: e.target.checked ? [...now.days, d].sort() : now.days.filter((x) => x !== d) })} /> {WEEKDAYS[d]}</label>)}
          </div>
        </fieldset>
      )}
      {now.every === "month" && (
        <Field label="On day">
          {(id) => <select id={id} value={now.day} onChange={(e) => change({ day: Number(e.target.value) })}>{Array.from({ length: 30 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}<option value={31}>the last day</option></select>}
        </Field>
      )}
      <Field label="At (Indian time)" hint={next ? `Next start: ${when(next.toISOString())}, once the workflow is on.` : undefined}>
        {(id) => <input id={id} type="time" value={now.at} onChange={(e) => change({ at: e.target.value })} />}
      </Field>
      <p className="hint">If the server is not running at that time, it starts up to 2 hours later. After that the start is left out, and Run history says so.</p>
    </>
  );
}

export function WaitForm({ data, set, words }: Props<"wait">) {
  const until = data.how === "until";
  return (
    <>
      <Field label="Wait">
        {(id) => <select id={id} value={data.how} onChange={(e) => set({ how: e.target.value as BoxData["wait"]["how"] })}><option value="for">for some time</option><option value="until">until a date</option></select>}
      </Field>
      {until ? <TextWithWords label="Date" hint="Such as {{Due_date}}, 26/12/2026 or 26 Dec 2026, 4:30 pm. If it is over already, the run goes on at once." value={data.until} onChange={(text) => set({ until: text })} words={words} /> : (
        <fieldset>
          <legend>How long</legend>
          <div className="item">
            <input type="number" min={1} max={1000} aria-label="How long" value={data.amount || ""} onChange={(e) => set({ amount: Number(e.target.value) })} />
            <select aria-label="Unit" value={data.unit} onChange={(e) => set({ unit: e.target.value as TimeUnit })}>{["minutes", "hours", "days", "months"].map((u) => <option key={u}>{u}</option>)}</select>
          </div>
        </fieldset>
      )}
      {(until || data.unit === "days" || data.unit === "months") && (
        <Field label="Go on at (optional)" hint={until ? "Empty: at the time that the date has, or else at midnight." : "Empty: at the same time of the day as now."}>
          {(id) => <input id={id} type="time" value={data.at} onChange={(e) => set({ at: e.target.value })} />}
        </Field>
      )}
      <p className="hint">The run stops here and goes on by itself. Run history shows the runs that wait, and can stop them.</p>
    </>
  );
}
