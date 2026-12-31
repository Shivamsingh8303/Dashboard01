import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { calcScore, byScore, normalizeRow, filterRows, aggregateEmployees, aggregateDepartments, employeesFrom, kpiTotals, latestScores, periodLabel } from "../kpi.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
test("frontend and backend kpi.js are identical", () => assert.equal(read("../kpi.js"), read("../../frontend/src/kpi.js")));
test("score formula", () => { assert.equal(calcScore(10, 6, 2), -30); assert.equal(calcScore(0, 5, 0), 0); });
test("no planned work: no score, last in every list, in no score band", () => {
  const rows = [["Idle", 0, 0, 0, "HR"], ["Good", 4, 4, 0, "MIS"], ["Weak", 4, 1, 0, "MIS"]].map(([name, planned, onTime, late, dept]) => normalizeRow({ date: "01/12/2026", name, dept, planned, actual: onTime, onTime, late, active: "Active" }));
  assert.deepEqual(employeesFrom(rows).map((e) => [e.name, e.score]), [["Good", 0], ["Weak", -75], ["Idle", null]]);
  assert.deepEqual(aggregateDepartments(rows).map((d) => [d.dept, d.avg]), [["MIS", -37.5], ["HR", null]]);
  assert.deepEqual([null, -5, 0, null, -9].sort((a, b) => byScore(a, b, "asc")), [-9, -5, 0, null, null]);
  assert.deepEqual(filterRows(rows, { score: "b1" }).map((r) => r.name), ["Good"]);
  assert.equal(aggregateEmployees(rows)[0].score, null);
});
test("filters and totals", () => {
  const rows = [
    { date: "01/12/2026", name: "A", dept: "MIS", planned: 4, actual: 3, onTime: 2, late: 1, pending: 1, score: -20, active: "Active" },
    { date: "", name: "B", dept: "Qc", planned: 2, actual: 2, onTime: 2, late: 0, pending: 0, score: 0, active: "Active" },
  ].map(normalizeRow);
  assert.equal(filterRows(rows, { dept: ["QC"] }).length, 1);
  assert.equal(filterRows(rows, { start: new Date(2026, 11, 1) }).length, 1); // undated rows drop out
  assert.equal(filterRows(rows, { score: "b1" })[0].name, "B");
  assert.equal(aggregateEmployees(rows)[0].score, -37.5);
  assert.deepEqual([kpiTotals(rows).planned, kpiTotals(rows).avg], [6, "-25.00"]);
});
test("work of a coming date is not pending and not in the score", () => {
  const rows = [["30/12/2026", 4, 4], ["31/12/2026", 2, 1], ["01/01/2027", 9, 0], ["", 1, 1]].map(([date, planned, onTime]) => normalizeRow({ date, name: "A", dept: "MDO", planned, actual: onTime, onTime, late: 0, pending: planned - onTime, active: "Active" }));
  const at = (d, o) => { const k = kpiTotals(filterRows(rows, { today: d, ...o })); return [k.planned, k.pending]; };
  assert.deepEqual(at(new Date(2026, 11, 31, 9)), [7, 1]); // today counts
  assert.deepEqual(at(new Date(2026, 11, 31, 9), { end: new Date(2027, 0, 31) }), [6, 1]); // also when the chosen dates go beyond today
  assert.deepEqual(at(new Date(2027, 0, 1)), [16, 10]);
});
test("latest week, month and year go by the date, not by the biggest week number", () => {
  const row = (date, week, planned, onTime) => normalizeRow({ date, week, name: "A", dept: "MIS", planned, actual: onTime, onTime, late: 0, active: "Active", monthYear: date.slice(3), year: date.slice(6) });
  const rows = [row("30/12/2024", "53", 10, 0), row("20/12/2026", "52", 10, 5), row("28/12/2026", "53", 10, 10), row("01/12/2026", "49", 10, 0), row("01/02/2026", "6", 10, 10)];
  assert.deepEqual(latestScores(rows), { weekly: 0, monthly: -50, yearly: -37.5 });
  assert.deepEqual(latestScores([row("30/12/2025", "53", 10, 0), row("02/01/2026", "1", 4, 4)]), { weekly: 0, monthly: 0, yearly: 0 });
  assert.deepEqual(latestScores([row("", "", 3, 3)]), { weekly: null, monthly: null, yearly: null });
  assert.deepEqual(rows.slice(0, 3).map((r) => periodLabel(r, "week")), ["Week 53 · 2024", "Week 52 · 2026", "Week 53 · 2026"]);
  assert.deepEqual(["month", "year"].map((x) => periodLabel(rows[4], x)), ["02/2026", "2026"]); assert.equal(periodLabel(row("", "", 1, 1), "month"), "No date in the sheet");
});
test("a day without work does not lift the average score", () => {
  const r = (planned, onTime) => normalizeRow({ date: "01/12/2026", name: "A", dept: "MIS", planned, actual: onTime, onTime, late: 0, score: planned ? -50 : 0, active: "Active" });
  assert.equal(kpiTotals([r(10, 5), r(0, 0), r(0, 0)]).avg, "-50.00");
});
