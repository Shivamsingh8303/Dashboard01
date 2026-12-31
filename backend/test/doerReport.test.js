import test from "node:test";
import assert from "node:assert/strict";
import { createDoerReports, parseDaily, report } from "../doerReport.js";

const day = (d) => Date.parse(d) / 864e5 + 25569;
const H = ["Total TODAY Activities (Planned)", "TOTAL Activities done (Actual)", "Activities Late Done", "Activities done -On time", "PENDING ACTIVITES", "SCORING", ""];
const none = ["", "", "", "", "", "", ""];
const ROWS = [
  ["", "", "TOTAL", ...none.slice(1), '"MIS  Ultimate\nChecklist"', ...none.slice(1), "No heads", ...none.slice(1), ...none],
  [6, "To", ...H, ...H, ...none, ...H],
  [day("2026-11-30"), 0, 9, 9, 9, 9, 9, 0, "", 7, 7, 0, 7, 0, 0, ""],
  [day("2026-12-01"), 0, 9, 9, 9, 9, 9, 0, "", 5, 5, 3, 2, 0, -30, "", 2, 1, 1, 0, 1, 0, "", "", "", "", "", "", "", ""],
  [day("2026-12-30"), 0, 9, 9, 9, 9, 9, 0, "", 0, 0, 0, 0, 0, 0, "", "#REF!", 0, 0, 0, 0, 0, "", 1, 1, 0, 1, 0, 0, ""],
];
const URL = "https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuvwxyz/edit";
const make = (o = {}) => { const s = { reads: 0, t: 0, fail: null }; return { s, get: createDoerReports({ isDoer: (n) => n === "ASHA_1", findLink: async () => URL, read: async (id) => { s.reads++; s.id = id; if (s.fail) throw s.fail; return ROWS; }, now: () => s.t, ...o }) }; };

test("work per sheet for the chosen dates, both days included", () => {
  const { sheets, total } = report(parseDaily(ROWS), "2026-12-01", "2026-12-30");
  assert.deepEqual(sheets.map((s) => [s.name, s.planned, s.actual, s.late, s.onTime, s.pending, s.score, s.broken]), [
    ["MIS Ultimate Checklist", 5, 5, 3, 2, 0, -30, false], ["No heads", 2, 1, 1, 0, 1, -75, true], ["", 1, 1, 0, 1, 0, 0, false]]);
  assert.deepEqual(total, { planned: 8, actual: 7, late: 4, onTime: 3, pending: 1, score: -37.5 });
});

test("no dates: every day; no planned work: no score", () => {
  assert.equal(report(parseDaily(ROWS)).total.planned, 15);
  assert.equal(report(parseDaily(ROWS), "2027-01-01", "2027-01-31").total.score, null);
});

test("one read for everybody who asks, a new one after 5 minutes, the old data if that fails", async () => {
  const { s, get } = make(), ask = () => get({ name: "ASHA_1", from: "2026-12-01", to: "2026-12-01" });
  const [a] = await Promise.all([ask(), ask()]); await ask();
  assert.equal(s.reads, 1); assert.equal(s.id, "abcdefghijklmnopqrstuvwxyz"); assert.equal(a.total.planned, 7); assert.equal(a.url, URL);
  s.t = 6 * 60_000; s.fail = { code: 429 };
  const old = await ask(); assert.equal(s.reads, 2); assert.equal(old.ok && old.stale, true);
});

test("says what is wrong", async () => {
  const { s, get } = make(), ask = async () => (await get({ name: "ASHA_1" })).error;
  assert.match((await get({ name: "Nobody" })).error, /not on the dashboard/); assert.match((await get()).error, /not on the dashboard/); assert.equal(s.reads, 0);
  for (const [code, text] of [[403, /not shared/], [404, /not shared/], [429, /busy/], [400, /no Performance-Daily/], [500, /could not be read/]]) { s.fail = { code }; assert.match(await ask(), text); }
  assert.match((await make({ findLink: async () => "#REF!" }).get({ name: "ASHA_1" })).error, /No sheet is linked/);
  assert.match((await make({ read: async () => [["x"]] }).get({ name: "ASHA_1" })).error, /different layout/);
});
