import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { calcScore, byScore, normalizeRow, filterRows, aggregateEmployees, aggregateDepartments, employeesFrom, kpiTotals } from "../kpi.js";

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
  assert.deepEqual([kpiTotals(rows).planned, kpiTotals(rows).avg], [6, "-10.00"]);
});
