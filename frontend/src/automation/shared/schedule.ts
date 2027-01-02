/** Workflows that start by the clock. All times are Indian time. Used by the server and the web app. */

/** `at`: "10:00". `days`: of the week, 0 is Sunday. `day`: of the month; a shorter month uses its last day. */
export type Schedule = { every: "day" | "week" | "month"; at: string; days: number[]; day: number };

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
export const newSchedule = (): Schedule => ({ every: "day", at: "10:00", days: [1, 2, 3, 4, 5, 6], day: 1 });

const DAY = 24 * 3600_000;
const INDIA = 5.5 * 3600_000;
const dayNo = (at: Date) => Math.floor((at.getTime() + INDIA) / DAY);
const timeOn = (day: number, clock: string) => {
  const [hours, minutes] = clock.split(":").map(Number);
  return new Date(day * DAY - INDIA + (hours! * 60 + minutes!) * 60_000);
};

/** That time of the day on which `date` falls in India. */
export const clockOn = (date: Date, clock: string) => timeOn(dayNo(date), clock);

/** The first start after `after`. Null when the schedule never comes. */
export function nextTime({ every, at, days, day }: Schedule, after: Date): Date | null {
  // Two months always hold the next start.
  for (let no = dayNo(after), end = no + 62; no <= end; no++) {
    const start = timeOn(no, at), date = new Date(no * DAY);
    if (start <= after) continue;
    if (every === "week" && !days.includes(date.getUTCDay())) continue;
    if (every === "month" && date.getUTCDate() !== Math.min(day, new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate())) continue;
    return start;
  }
  return null;
}

/** "16:30" as "4:30 pm". */
export function clockText(clock: string): string {
  if (!CLOCK.test(clock)) return "(no time)";
  const hours = Number(clock.slice(0, 2));
  return `${hours % 12 || 12}:${clock.slice(3)} ${hours < 12 ? "am" : "pm"}`;
}

export function scheduleText({ every, at, days, day }: Schedule): string {
  const on = every === "day" ? "Every day" : every === "week" ? `Every ${WEEKDAYS.filter((_, i) => days.includes(i)).join(", ") || "(no day)"}` : day === 31 ? "On the last day of every month" : `On day ${day} of every month`;
  return `${on} at ${clockText(at)}`;
}
