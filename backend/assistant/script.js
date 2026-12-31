// Ready-made answers (backend/bsm-assistant) filled with the dashboard's own rows.
import { createRequire } from "node:module";
import bsm from "../bsm-assistant/src/index.js";
import { fmtDate } from "../kpi.js";
import { todayIST } from "./functions.js";
import { filterRows } from "../kpi.js";
import { isWhy } from "./gemini.js";

// Answers that hold no scores: company facts, greetings, help. They still work with the Scoring data connector off.
const answers = createRequire(import.meta.url);
const FIXED = new Set(["date", "time", "unclear", "error", ...["company", "welcome", "scoring", "reports"].flatMap((f) =>
  Object.entries(answers(`../bsm-assistant/src/answers/${f}.js`)).filter(([, a]) => f === "welcome" || a.q).map(([k]) => k))]);
export const holdsScores = (intent) => !FIXED.has(intent);
const COMPANY = new Set(Object.keys(answers("../bsm-assistant/src/answers/company.js")));
export const aboutCompany = (intent) => COMPANY.has(intent);

const FRESH = /\d{2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} [AP]M/g;
const syncTime = (iso) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true })
    .formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod}`;
};

// Call once at server start: the package keeps one shared set of data.
export function createScript(store) {
  let builtFor = "";
  const bot = bsm.createAssistant({
    // Same rows the dashboard shows. Inactive people are already left out there, so all of these count.
    // Dates that have not come yet are left out, like on the dashboard.
    getScoringRows: () => filterRows(store.get().rows, { today: todayIST() }).map((r) => ({
      name: r.name, dept: r.dept, date: isNaN(r.date) ? "" : fmtDate(r.date),
      planned: r.planned, done: r.actual, late: r.late, ontime: r.onTime, active: true,
    })),
  });

  // -> { text, table, suggestions, intent } or null when the AI should answer
  return async function reply(question, { name = "", hasAi = false } = {}) {
    const data = store.get();
    const key = `${data.version}|${fmtDate(todayIST())}`; // new sync or new day: rebuild the totals first
    if (key !== builtFor) { await bot.refresh(); builtFor = key; }
    const r = await bot.reply(question, { name });
    if (!r || r.intent === "error") return null;
    // With AI available, it does better on "why" questions and on names the script cannot find.
    if (hasAi && (r.intent === "not_found" || (r.table && isWhy(question)))) return null;
    if (r.intent === "data_fresh" || r.intent === "data_wrong") r.text = r.text.replace(FRESH, syncTime(data.asOf)); // the real sync time
    return r;
  };
}
