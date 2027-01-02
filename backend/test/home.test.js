import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRow, filterRows, aggregateEmployees, kpiTotals } from "../kpi.js";
import { homeNumbers, findPages } from "../../frontend/src/home/homeData.js";

const row = (name, dept, planned, onTime, late, pending, date = "01/12/2026") => normalizeRow({ date, name, dept, planned, actual: onTime + late, onTime, late, pending, active: "Active" });
const ROWS = [row("VIKAS", "MIS", 100, 10, 5, 85), row("ANU", "MIS", 20, 15, 0, 5), row("BOSS", "MDO", 10, 12, 0, -2), row("IDLE", "MDO", 0, 0, 0, 0), row("ANU", "MIS", 50, 0, 0, 50, "01/12/2030")];
const home = (o = {}, see = { scope: "all" }) => { const r = filterRows(ROWS, { ...o, today: new Date(2026, 11, 31) }); return homeNumbers({ kpis: kpiTotals(r), people: aggregateEmployees(r), depts: o.dept, see }); };

test("Home shows the totals of Employee Performance, only up to today", () => {
  const r = filterRows(ROWS, { dept: ["MIS"], today: new Date(2026, 11, 31) }), k = kpiTotals(r), h = home({ dept: ["MIS"] });
  assert.deepEqual([h.score, h.pending, h.records, h.people, h.completion], [Number(k.avg), k.pending, k.records, k.total, Number(k.completion)]);
  assert.equal(h.pending, 90); assert.equal(h.share, 94);
  assert.equal(h.sentence, "MIS has 90 activities pending, and 85 of them are with VIKAS. Start there.");
  assert.equal(h.farAhead, true);
});
test("Home: pending never below 0, completion never above 100", () => {
  const h = home({ dept: ["MDO"] });
  assert.deepEqual([h.pending, h.completion, h.waiting.length, h.sentence], [0, 100, 0, "No pending work right now."]);
});
test("Home: who has no planned work is not on the podium", () => { assert.deepEqual(home().best.map((p) => p.name), ["BOSS", "ANU", "VIKAS"]); assert.equal(home({ dept: ["HR"] }).score, null); });
test("Home: the sentence fits who reads it", () => {
  assert.match(home().sentence, /^All departments have 88 activities/);
  assert.equal(home({ search: "anu" }, { scope: "own", employee: "ANU" }).sentence, "You have 5 activities pending.");
  assert.match(home({ dept: [] , search: "mis" }, { scope: "department", dept: "MIS" }).sentence, /^MIS has 90/);
  assert.equal(home({ dept: ["HR"] }).sentence, "There are no activities for this choice yet.");
});
test("Home: search and filter of the page cards", () => {
  const p = [{ label: "Score", text: "Department scores", group: "Performance" }, { label: "Connectors", text: "Apps", group: "Admin" }];
  assert.equal(findPages(p, "All", " SCORE ").length, 1); assert.equal(findPages(p, "Admin", "score").length, 0); assert.equal(findPages(p, "Admin", "").length, 1);
});
